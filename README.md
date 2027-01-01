# dsh-antigravity-quota-board

一个给 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）用的插件：把本机已登录的 Antigravity（`agy` CLI）账号的额度做成看板，显示在左侧栏、完整页面和侧栏底部卡片里。

- 每个账号一张卡片：**套餐档位**（如 `ULTRA 20x` / `ULTRA 5x`）、**Claude** 与 **Gemini** 两组额度、`5h` 与 `周` 两个窗口
- 百分比表示**剩余额度**，并带重置倒计时（天/时/分），每 30 秒自动重算；悬停可看完整重置时间
- 侧栏底部紧凑卡：每个账号一行，显示档位徽章 + Gemini 的 `5h` / `周` 百分比与倒计时（7 列对齐，倒计时在百分比右侧）
- 打开页面、点击刷新或**每小时自动刷新**时查询一次；所有账号并行查询（上限 4 个）
- 百分比颜色分级：`< 50%` 橙色、`0%` 红色、禁用窗口灰色
- 不收集遥测，不显示、不保存访问令牌

> 非官方项目，与 Google 无关。数据来自本机官方 Antigravity CLI。

## 环境要求

| 依赖 | 说明 |
|---|---|
| DSH | Desktop / Web profile，版本 `^0.4.0-rc.1`（在 0.4.0-rc.1 + Windows 11 上测试） |
| Antigravity CLI | 官方 `agy`，至少登录一个账号；Windows 默认装在 `%LOCALAPPDATA%\agy\bin\agy.exe`，也可放在 `PATH`（已在 1.6.4 和 1.6.7 上测试） |
| Python | 3.10+，需要 `cryptography` 包（用于解密本机账号文件）；可用 `AGY_PYTHON` 指定解释器路径 |
| OAuth 桌面客户端凭据 | 用于刷新 Google access token，见下方“配置” |

### 准备 `agy`

1. 安装官方 CLI（Windows PowerShell）：

   ```powershell
   irm https://antigravity.google/cli/install.ps1 | iex
   ```

2. 登录账号：

   ```powershell
   agy login
   ```

3. 确认额度命令可用（会打印 JSON）：

   ```powershell
   agy -p /usage --output-format json
   ```

多账号：Antigravity 桌面版 / CLI 会把已登录账号保存在 `~/.gemini/antigravity-cli/accounts/*.json`（加密），本插件会读取全部账号；命令行当前激活的账号保存在 `~/.gemini/antigravity-cli/antigravity-oauth-token`。

### 安装 Python 依赖

```powershell
python -m pip install cryptography
```

## 安装插件

在 DSH 的 **插件（Plugins）** 页面选择 **添加插件**，填入下面的安装标识（spec）：

```text
github:aiy365/dsh-antigravity-quota-board
```

也可以填本机目录路径（例如 `C:\code\dsh-antigravity-quota-board`）。安装后在插件页启用它；如果左侧栏没出现入口或看板是旧缓存，按 `Ctrl+R` 刷新页面。

## 配置

额度查询脚本按下面的优先级找 OAuth 桌面客户端凭据：

1. 环境变量 `AGY_CLIENT_ID` 和 `AGY_CLIENT_SECRET`
2. `~/.config/agy-usage/credentials.json`
3. `~/.config/agy-quota/credentials.json`（兼容旧工具）
4. `~/.gemini/antigravity-cli/oauth_client.json`

文件格式（把示例值换成真实凭据；**不要**提交到 Git）：

```json
{
  "client_id": "YOUR_CLIENT_ID",
  "client_secret": "YOUR_CLIENT_SECRET"
}
```

本仓库**不包含**任何 OAuth client secret、token 或账号文件。这些凭据来自本机的 Antigravity 桌面客户端，用于向 Google OAuth 接口刷新 access token（这些账号的现有 token 大约一小时后过期）。没有凭据时，脚本会尝试直接把已保存的 access token 交给 `agy`，在 token 过期前仍可用，但过期后会失败。

其它可选环境变量：

| 变量 | 作用 |
|---|---|
| `AGY_PYTHON` | 指定运行 `agy-usage-all.py` 的 Python 解释器 |
| `AGY_CLIENT_ID` / `AGY_CLIENT_SECRET` | OAuth 桌面客户端凭据 |

## 工作原理

1. 插件 Host 端（`index.js`）在 `GET /api/antigravity-quota/data` 提供只读接口，每次请求启动插件目录中的 `agy-usage-all.py`（单飞：并发请求共享同一次查询）。
2. `agy-usage-all.py` 读取 `~/.gemini/antigravity-cli/accounts/*.json`，用 `account-token.key` 做 AES-256-GCM 解密取出 refresh token；同时对 `antigravity-oauth-token` 里的当前 CLI 账号做去重。
3. 每个账号先向 Google OAuth 刷新得到新的 access token，然后写入一个**隔离的临时 HOME**（`HOME`、`USERPROFILE`、`GEMINI_CLI_HOME`、`ANTIGRAVITY_GEMINI_DIR`、`ANTIGRAVITY_APP_DATA_DIR`），在该环境下运行：

   ```text
   agy -p /usage --output-format json --no-server
   ```

   其中设置 `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`，强制 CLI 使用隔离 HOME 里的 token 文件。**这一步不能省**：否则 CLI 会优先使用系统钥匙串里的全局登录（`gemini:antigravity`），所有账号都会返回当前激活账号的额度；`--no-server` 则避免多个查询共用同一个本地 server 进程。运行完毕即删除临时 HOME。
4. 解析输出里的 `command.data.groups`：
   - `Gemini Models` → `gemini`
   - `Claude and GPT models`（名称含 `claude` 或 `gpt`）→ `claude`
   - 每个组包含 `weekly` 与 `5h` 两个 bucket：`remaining_fraction` → 剩余百分比，`reset_time` → 重置时间，`disabled` → 该窗口是否不适用
5. 套餐档位来自 `POST https://daily-cloudcode-pa.googleapis.com/v1internal:loadCodeAssist` 的 `paidTier` / `currentTier`：
   - `g1-ultra-tier` → `ULTRA 20x`
   - `g1-ultra-lite-tier`（含 lite / 5x 字样）→ `ULTRA 5x`
   - 其它 → `PRO` / `FREE` / 空
6. “当前激活账号”通过 `agy login --status`（能读到系统钥匙串的真实登录态）判断，取不到时回退到比对 `antigravity-oauth-token` 文件。
7. Host 端把结果裁剪为 `{ email, active, status, tier, claude: {fiveHour, weekly}, gemini: {fiveHour, weekly} }` 发给浏览器；令牌不会离开 Host。

**为什么不用 quota summary 接口**：实测（2026-10 起）Cloud Code 的 `retrieveUserQuotaSummary` 对 Pro/Ultra 账号只返回 “Claude and GPT models” 组，缺失 Gemini 组；只有 `agy /usage` 同时返回两组。本插件因此始终以 CLI 输出为准。

**为什么显式刷新 token**：`agy` 在隔离 HOME 下遇到过期 token 时不可靠（不回写 token 文件、档位取不到、多账号可能返回相同数据），所以由脚本自己刷新并把新 token 交给 `agy`。

## 隐私与安全

- 所有操作都在本机完成；除 Google OAuth、Cloud Code `loadCodeAssist` 和 `agy` 自身的请求外，不向第三方发送数据。
- 输出给浏览器/界面的只有：邮箱、是否当前激活、状态、档位、剩余百分比、重置时间、是否禁用。
- 访问令牌、refresh token、`client_secret` 不会出现在页面、日志或标准输出里。
- 脚本只读取本机 Antigravity CLI 相关文件；不修改它们。
- 出于隐私原因，本仓库不包含任何示例账号的真实邮箱或凭据。

## 已知限制

- 主要面向 Windows（`taskkill /T`、`%LOCALAPPDATA%\agy\bin\agy.exe` 路径）；其它平台理论上可用 `PATH` 中的 `agy` + 隔离 HOME，但未实测。
- 只识别 `~/.gemini/antigravity-cli/accounts/*.json` 和 `antigravity-oauth-token` 两种本机存储；其它登录方式不会出现。
- 带多个账号时一次查询约 8–15 秒（并行，最多 4 个）；Host 超时 150 秒。
- 如果账号的 `agy /usage` 输出缺少某组或某窗口，对应位置显示 `—`；禁用的窗口显示“不适用”。
- 档位名称是对官方接口字段的启发式解码，上游改名后可能显示不准确。
- 底部紧凑卡按设计只显示 Gemini 两列；Claude 额度请在完整看板页查看。
- 刷新凭据需要 Google OAuth 桌面客户端凭据（见“配置”）；本仓库不附带。

## 开发与测试

```powershell
node --check index.js
node --check client.js
node tests/unit.test.mjs
python -m py_compile agy-usage-all.py
python agy-usage-all.py   # 需要本机已登录 agy 并配置好凭据；打印 JSON 数组
```

仓库结构：

```text
index.js            Host 端：注册 GET /api/antigravity-quota/data，调用 helper 并裁剪数据
client.js           浏览器端：左侧栏图标、完整看板页、底部紧凑卡
agy-usage-all.py    独立 Python 脚本：发现账号、刷新 token、调用 agy CLI、解析输出
cordis.patch.yml    DSH bundle patch：插入插件行
locale/zh.json      中文标题/描述
locale/en.json      英文标题/描述
icon.svg            侧栏图标
tests/unit.test.mjs 打包、Host 纯函数与仓库卫生检查
```

## English

`dsh-antigravity-quota-board` is a plugin for DeepSeek Harness that shows Antigravity (`agy` CLI) quota for every account signed in on the local machine:

- Full board page, sidebar entry, and a compact sidebar-footer card
- Plan tier badge (`ULTRA 20x` / `ULTRA 5x`), Claude and Gemini quotas for the 5-hour and weekly windows, remaining percentages, and live reset countdowns
- Hourly auto-refresh, 30-second countdown ticks, and full reset times on hover
- Only reads local Antigravity CLI state through `agy -p /usage --output-format json`; tokens never reach the browser UI and nothing is collected remotely

Requirements: DSH `^0.4.0-rc.1`, the official Antigravity CLI (`agy`) with at least one signed-in account, Python 3.10+ with `cryptography`, and Google OAuth desktop client credentials (via `AGY_CLIENT_ID`/`AGY_CLIENT_SECRET` or `~/.config/agy-usage/credentials.json`) so expired access tokens can be refreshed. Credentials are never bundled in this repository.

Install: in DSH, open **Plugins → Add plugin** and enter `github:aiy365/dsh-antigravity-quota-board` (or a local directory path).

Tested on Windows 11 with DSH 0.4.0-rc.1 and agy 1.6.4 / 1.6.7. Licensed under MIT.

## 致谢

- [Google Antigravity](https://antigravity.google/) 及其 CLI
- [DeepSeek Harness](https://github.com/deepseek-ai) 插件机制
- 本机账号发现与 token 解密的思路参考了社区工具 `agy-quota`

## License

[MIT](./LICENSE)
