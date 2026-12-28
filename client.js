window.__ModuleLoader__.load({
  id: 'dsh-antigravity-quota-board',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const PACKAGE_NAME = 'dsh-antigravity-quota-board';
    const NS = 'antigravity-quota';
    const PANEL_ID = PACKAGE_NAME + ':quota-board';
    const DATA_PATH = 'api/antigravity-quota/data';

    const zh = {
      nav: 'Antigravity 额度看板',
      title: 'Antigravity 额度看板',
      subtitle: '本机 Antigravity CLI · {count} 个账号',
      refresh: '刷新',
      refreshing: '刷新中…',
      updatedAt: '刷新于 {time}',
      loading: '正在读取额度…',
      loaded: '额度已更新',
      active: '当前激活',
      tierLabel: 'Tier',
      claude: 'Claude',
      gemini: 'Gemini',
      fiveHour: '5h 剩余',
      weekly: '周剩余',
      notInEffect: '不适用',
      noData: '无数据',
      accountError: '无法读取该账号的额度（{status}）。',
      empty: '没有检测到已登录的 Antigravity 账号。请先运行 agy 完成登录，然后刷新。',
      legend: '百分比为剩余额度；「—」表示暂无可用额度数据。',
      resetsAt: '重置：{time}',
      noReset: '无重置时间',
      geminiUnavailable: '接口未返回 Gemini 配额组（该账号目前只有 Claude/GPT 配额）',
      footerTitle: 'Antigravity 额度',
      footerError: '额度读取失败',
      autoRefresh: '每 1 小时自动刷新',
      cdDays: '{d}天{h}时',
      cdHours: '{h}时{m}分',
      cdMinutes: '{m}分',
      cdSoon: '<1分',
      cdExpired: '即将重置',
      tag5h: '5h',
      tagWeek: '周',
      refreshProgress: '正在刷新额度',
      accountsLabel: '账号额度',
      errorNotFound: '未找到本机的 Antigravity CLI（agy）或额度辅助脚本。',
      errorUnauthorized: 'DSH 登录已失效，请重新登录后再试。',
      errorNetwork: '无法连接到 DSH 主机。',
      errorTimeout: '额度查询超时，请稍后重试。',
      errorCliFailed: '额度查询失败。',
      errorCliFailedCode: '额度查询失败（退出码 {code}）。',
      errorBadOutput: '无法解析额度查询的输出。',
      errorUnavailable: '数据接口不可用，请确认插件已启用。',
      errorHttp: '请求失败（HTTP {status}）。',
      errorUnknown: '读取额度时发生未知错误。',
    };

    const en = {
      nav: 'Antigravity quota board',
      title: 'Antigravity quota board',
      subtitle: 'Local Antigravity CLI · {count} accounts',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      updatedAt: 'Refreshed {time}',
      loading: 'Reading quotas…',
      loaded: 'Quotas updated',
      active: 'Active',
      tierLabel: 'Tier',
      claude: 'Claude',
      gemini: 'Gemini',
      fiveHour: '5h left',
      weekly: 'Weekly left',
      notInEffect: 'Not in effect',
      noData: 'No data',
      accountError: 'Couldn’t read this account’s quotas ({status}).',
      empty: 'No signed-in Antigravity accounts were found. Sign in with agy first, then refresh.',
      legend: 'Percentages are remaining quota. “—” means no quota data is available.',
      resetsAt: 'Resets {time}',
      noReset: 'No reset time',
      geminiUnavailable: 'The API returned no Gemini quota group (this account currently has Claude/GPT quota only)',
      footerTitle: 'Antigravity quota',
      footerError: 'Quota unavailable',
      autoRefresh: 'Refreshes every hour',
      cdDays: '{d}d {h}h',
      cdHours: '{h}h {m}m',
      cdMinutes: '{m}m',
      cdSoon: '<1m',
      cdExpired: 'resetting',
      tag5h: '5h',
      tagWeek: 'wk',
      refreshProgress: 'Refreshing quotas',
      accountsLabel: 'Account quotas',
      errorNotFound: 'The local Antigravity CLI (agy) or the bundled quota helper wasn’t found.',
      errorUnauthorized: 'Your DSH session has expired. Sign in again and retry.',
      errorNetwork: 'Couldn’t reach the DSH host.',
      errorTimeout: 'The quota query timed out. Try again shortly.',
      errorCliFailed: 'The quota query failed.',
      errorCliFailedCode: 'The quota query failed (exit code {code}).',
      errorBadOutput: 'Couldn’t read the quota query output.',
      errorUnavailable: 'The data endpoint is unavailable. Make sure the plugin is enabled.',
      errorHttp: 'Request failed (HTTP {status}).',
      errorUnknown: 'Something went wrong while reading quotas.',
    };

    const EMPTY_BUCKETS = Object.freeze({ fiveHour: null, weekly: null });

    /** Last successful snapshot, kept for the plugin lifetime so reopening the board is instant. */
    let cached = null;

    const STYLES = `
      .aqb-page {
        display: flex;
        inline-size: 100%;
        block-size: 100%;
        min-inline-size: 0;
        min-block-size: 0;
        overflow: hidden;
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary);
        font-size: 14px;
        line-height: 1.6;
      }
      .aqb-scroll {
        flex: 1 1 auto;
        min-inline-size: 0;
        min-block-size: 0;
        overflow-x: hidden;
        overflow-y: auto;
        scrollbar-gutter: stable;
      }
      .aqb-content {
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        inline-size: 100%;
        max-inline-size: calc(880px + 2 * clamp(24px, 4vw, 48px));
        min-block-size: 100%;
        margin: 0 auto;
        padding: 0 clamp(24px, 4vw, 48px) 48px;
      }
      @media (max-width: 767px) {
        .aqb-content { padding-inline: 20px; }
      }
      .aqb-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px 16px;
        padding-block-start: 28px;
        margin-block-end: 20px;
      }
      :where([data-platform='darwin']) .aqb-head {
        padding-block-start: calc(28px + var(--dsh-frame-top-clearance, 0px));
      }
      .aqb-heading { flex: 1 1 240px; min-inline-size: 0; }
      .aqb-title { margin: 0; font-size: 20px; font-weight: 500; line-height: 28px; }
      .aqb-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        column-gap: 4px;
        row-gap: 2px;
        margin: 4px 0 0;
        font-size: 12.5px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary);
        font-variant-numeric: tabular-nums;
      }
      .aqb-metaItem::before { content: '·'; margin-inline-end: 6px; }
      .aqb-refresh {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        block-size: 32px;
        padding: 0 12px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        line-height: 20px;
        white-space: nowrap;
        cursor: pointer;
        transition: background-color 120ms ease;
      }
      .aqb-refresh:disabled { opacity: 0.62; cursor: default; }
      .aqb-refresh:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .aqb-refresh:active:not(:disabled) {
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, var(--dsw-alias-bg-layer-1));
      }
      @media (hover: hover) {
        .aqb-refresh:hover:not(:disabled) {
          background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, var(--dsw-alias-bg-layer-1));
        }
      }
      .aqb-refreshIcon { flex: none; display: block; }
      .aqb-refreshIcon[data-spinning='true'] { animation: aqb-spin 900ms linear infinite; }
      @keyframes aqb-spin { to { transform: rotate(360deg); } }
      .aqb-loading {
        appearance: none;
        -webkit-appearance: none;
        display: block;
        inline-size: 100%;
        block-size: 2px;
        margin: -8px 0 18px;
        border: 0 solid;
        border-radius: 999px;
        overflow: clip;
        background: var(--dsw-alias-border-l2);
        container-type: inline-size;
        --aqb-loading-duration: 1500ms;
      }
      .aqb-loading::-webkit-progress-bar { background: transparent; }
      .aqb-loading::-webkit-progress-value {
        background: var(--dsw-alias-brand-primary);
        border-radius: 999px;
        animation: aqb-indeterminate var(--aqb-loading-duration) infinite linear;
      }
      .aqb-loading::-moz-progress-bar {
        background: var(--dsw-alias-brand-primary);
        border-radius: 999px;
        animation: aqb-indeterminate var(--aqb-loading-duration) infinite linear;
      }
      @keyframes aqb-indeterminate {
        from, to { inline-size: 30%; margin-right: auto; }
        from { translate: -100%; }
        to { translate: 100cqi; }
      }
      .aqb-error {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        box-sizing: border-box;
        margin-block-end: 16px;
        padding: 10px 12px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-inline-start: 3px solid var(--dsw-alias-state-error-primary);
        border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .aqb-errorIcon { flex: none; margin-block-start: 2px; color: var(--dsw-alias-state-error-primary); }
      .aqb-errorText {
        margin: 0;
        min-inline-size: 0;
        font-size: 13px;
        line-height: 20px;
        color: var(--dsw-alias-label-primary);
        overflow-wrap: anywhere;
      }
      .aqb-list { display: flex; flex-direction: column; gap: 12px; margin: 0; padding: 0; list-style: none; }
      .aqb-card {
        container: aqb-card / inline-size;
        display: flex;
        flex-direction: column;
        gap: 14px;
        box-sizing: border-box;
        padding: 18px 20px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 12px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .aqb-card[data-active='true'] {
        border-color: var(--dsw-alias-border-l2);
        box-shadow: inset 3px 0 0 0 var(--dsw-alias-brand-primary);
      }
      .aqb-cardHead { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-inline-size: 0; }
      .aqb-email {
        margin: 0;
        min-inline-size: 0;
        max-inline-size: 100%;
        font-size: 14px;
        font-weight: 500;
        line-height: 20px;
        overflow-wrap: anywhere;
      }
      .aqb-tier {
        flex: none;
        display: inline-flex;
        align-items: center;
        block-size: 20px;
        padding: 0 8px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.03em;
        line-height: 1;
        white-space: nowrap;
      }
      .aqb-active {
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-inline-start: auto;
        padding: 2px 8px 2px 7px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent);
        font-size: 12px;
        font-weight: 500;
        line-height: 20px;
        color: var(--dsw-alias-brand-primary);
        white-space: nowrap;
      }
      .aqb-activeDot { flex: none; inline-size: 6px; block-size: 6px; border-radius: 50%; background: currentColor; }
      .aqb-note { margin: -4px 0 0; font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
      .aqb-note[data-tone='muted'] { color: var(--dsw-alias-label-secondary); }
      .aqb-note[data-tone='error'] { color: var(--dsw-alias-state-error-primary); }
      .aqb-quotas {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
        column-gap: 20px;
        align-items: stretch;
      }
      .aqb-group { display: flex; flex-direction: column; gap: 10px; min-inline-size: 0; }
      .aqb-groupTitle { margin: 0; font-size: 12px; font-weight: 500; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .aqb-cells { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; min-inline-size: 0; }
      .aqb-divider { inline-size: 1px; block-size: 100%; background: var(--dsw-alias-border-l2); }
      @container aqb-card (max-width: 559px) {
        .aqb-quotas { grid-template-columns: minmax(0, 1fr); row-gap: 14px; }
        .aqb-divider { inline-size: 100%; block-size: 1px; }
      }
      .aqb-cell { display: flex; flex-direction: column; gap: 5px; min-inline-size: 0; }
      .aqb-cellTop { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-block-size: 18px; }
      .aqb-cellLabel { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .aqb-flag {
        display: inline-flex;
        align-items: center;
        block-size: 16px;
        padding: 0 5px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 4px;
        font-size: 10.5px;
        line-height: 1;
        color: var(--dsw-alias-label-secondary);
        white-space: nowrap;
      }
      .aqb-cellValue { display: flex; align-items: baseline; gap: 1px; min-block-size: 28px; }
      .aqb-number {
        font-size: 22px;
        font-weight: 600;
        line-height: 28px;
        letter-spacing: -0.01em;
        font-variant-numeric: tabular-nums;
        color: var(--dsw-alias-label-primary);
      }
      .aqb-number[data-level='empty'] { color: var(--dsw-alias-state-error-primary); }
      .aqb-number[data-level='idle'], .aqb-number[data-level='none'] { color: var(--dsw-alias-label-secondary); }
      .aqb-unit { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .aqb-reset { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .aqb-bar {
        appearance: none;
        -webkit-appearance: none;
        display: block;
        inline-size: 100%;
        block-size: 4px;
        border: 0 solid;
        border-radius: 999px;
        overflow: clip;
        background: var(--dsw-alias-border-l2);
        --aqb-fill: var(--dsw-alias-state-success-primary);
      }
      .aqb-bar[data-level='warn'] { --aqb-fill: var(--dsw-alias-state-warn-primary); }
      .aqb-bar[data-level='empty'] { --aqb-fill: var(--dsw-alias-state-error-primary); }
      .aqb-bar[data-level='idle'] { --aqb-fill: var(--dsw-alias-state-idle-primary); }
      .aqb-bar::-webkit-progress-bar { background: transparent; }
      .aqb-bar::-webkit-progress-value {
        background: var(--aqb-fill);
        border-radius: 999px;
        transition: inline-size 300ms ease;
      }
      .aqb-bar::-moz-progress-bar {
        background: var(--aqb-fill);
        border-radius: 999px;
        transition: inline-size 300ms ease;
      }
      .aqb-legend { margin: 16px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
      .aqb-empty { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
      .aqb-sr {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        margin: -1px;
        padding: 0;
        border: 0;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }
      @media (prefers-reduced-motion: reduce) {
        .aqb-loading { --aqb-loading-duration: 12000ms; }
        .aqb-refreshIcon[data-spinning='true'] { animation-duration: 3000ms; }
        .aqb-refresh { transition: none; }
        .aqb-bar::-webkit-progress-value, .aqb-bar::-moz-progress-bar { transition: none; }
      }
    `;

    const FOOT_STYLES = `
      .aqb-foot { margin: 6px 8px 8px; padding: 8px 10px 9px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; display: flex; flex-direction: column; gap: 6px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
      .aqb-footHead { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .aqb-footTitle { font-size: 11px; font-weight: 600; line-height: 16px; color: var(--dsw-alias-label-primary); }
      .aqb-footTools { display: inline-flex; align-items: center; gap: 4px; }
      .aqb-footTime { font-size: 10.5px; line-height: 15px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
      .aqb-footRefresh { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; padding: 3px; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center; }
      .aqb-footRefresh:hover:not(:disabled) { color: var(--dsw-alias-brand-primary); }
      .aqb-footRefresh:disabled { opacity: 0.6; cursor: default; }
      .aqb-footRefresh:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .aqb-matrix { inline-size: 100%; border-collapse: collapse; font-size: 10.5px; line-height: 15px; font-variant-numeric: tabular-nums; }
      .aqb-matrix td { padding: 2px 0; text-align: right; vertical-align: baseline; white-space: nowrap; }
      .aqb-matrix td.aqb-mn { text-align: left; }
      .aqb-matrix td.aqb-mtagcell { padding-inline-start: 6px; text-align: right; }
      .aqb-matrix td.aqb-mcell { padding-inline-start: 3px; text-align: right; }
      .aqb-mname { display: inline-block; max-inline-size: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; color: var(--dsw-alias-label-primary); font-size: 10.5px; line-height: 15px; }
      .aqb-mtier { margin-inline-start: 2px; vertical-align: bottom; font-size: 9px; font-weight: 600; line-height: 13px; padding: 0 3px; border-radius: 3px; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); }
      .aqb-mtier[data-t='20'] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); }
      .aqb-mtag { flex: none; font-size: 9px; font-weight: 600; line-height: 13px; padding: 0 3px; border-radius: 3px; }
      .aqb-mtag[data-w='5h'] { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); }
      .aqb-mtag[data-w='wk'] { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); }
      .aqb-mv { font-size: 10.5px; font-weight: 600; line-height: 15px; color: var(--dsw-alias-label-primary); }
      .aqb-mreset { font-size: 10px; font-weight: 400; line-height: 14px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
      .aqb-mv[data-level='warn'] { color: var(--dsw-alias-state-warn-primary); }
      .aqb-mv[data-level='empty'] { color: var(--dsw-alias-state-error-primary); }
      .aqb-mv[data-level='idle'], .aqb-mv[data-level='none'] { color: var(--dsw-alias-label-secondary); font-weight: 500; }
      .aqb-footNote { margin: 0; font-size: 10.5px; line-height: 15px; color: var(--dsw-alias-label-secondary); }
      .aqb-footNote[data-tone='error'] { color: var(--dsw-alias-state-error-primary); }
      .aqb-footRefresh .aqb-refreshIcon[data-spinning='true'] { animation: aqb-spin 900ms linear infinite; }
      @keyframes aqb-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) {
        .aqb-footRefresh .aqb-refreshIcon[data-spinning='true'] { animation-duration: 3000ms; }
      }
    `;

    function boardUrl() {
      const relative = DATA_PATH.replace(/^\/+/, '');
      if (typeof document === 'undefined' || typeof document.baseURI !== 'string') return '/' + relative;
      const url = new URL(relative, document.baseURI);
      return url.pathname + url.search;
    }

    function pad2(value) {
      return value < 10 ? '0' + value : String(value);
    }

    function localClock(iso) {
      if (typeof iso !== 'string') return null;
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return null;
      return pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds());
    }

    function localDateTime(iso) {
      if (typeof iso !== 'string') return null;
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return null;
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
        + ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
    }

    function formatPercent(value) {
      return Number.isInteger(value) ? String(value) : value.toFixed(1);
    }

    function levelFor(percent) {
      if (percent <= 0) return 'empty';
      if (percent < 50) return 'warn';
      return 'ok';
    }

    function normalizePercent(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null;
      return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
    }

    function normalizeBucket(bucket) {
      if (bucket === null || typeof bucket !== 'object') return null;
      const percent = normalizePercent(bucket.percent);
      if (percent === null) return null;
      const resetAt = typeof bucket.resetAt === 'string' && bucket.resetAt !== '' && bucket.resetAt.length <= 64
        ? bucket.resetAt
        : null;
      return { percent, resetAt, disabled: bucket.disabled === true };
    }

    function normalizeQuotas(group) {
      const source = group !== null && typeof group === 'object' ? group : {};
      return {
        fiveHour: normalizeBucket(source.fiveHour),
        weekly: normalizeBucket(source.weekly),
      };
    }

    /**
     * Turn a Host snapshot into display rows, keeping the Host's account order
     * and de-duplicating by email. Every locally logged-in account is included.
     */
    function buildRows(payload) {
      if (payload === null || typeof payload !== 'object' || !Array.isArray(payload.accounts)) return [];
      const seen = new Set();
      const rows = [];
      for (const account of payload.accounts) {
        if (account === null || typeof account !== 'object' || typeof account.email !== 'string') continue;
        const email = account.email.trim();
        const key = email.toLowerCase();
        if (email === '' || seen.has(key)) continue;
        seen.add(key);
        const status = typeof account.status === 'string' && account.status !== '' ? account.status.slice(0, 40) : 'UNKNOWN';
        const tier = typeof account.tier === 'string' && account.tier !== '' ? account.tier.slice(0, 32) : null;
        const usable = status === 'ACTIVE';
        rows.push({
          email,
          active: account.active === true,
          status,
          tier,
          claude: usable ? normalizeQuotas(account.claude) : EMPTY_BUCKETS,
          gemini: usable ? normalizeQuotas(account.gemini) : EMPTY_BUCKETS,
        });
      }
      return rows;
    }

    function boardError(code, detail) {
      const error = new Error(code);
      error.boardError = true;
      error.code = code;
      if (detail !== null && typeof detail === 'object') {
        if (typeof detail.exitCode === 'number') error.exitCode = detail.exitCode;
        if (typeof detail.status === 'number') error.status = detail.status;
      }
      return error;
    }

    async function fetchBoard(signal) {
      let response;
      try {
        response = await fetch(boardUrl(), {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
          signal,
        });
      } catch (error) {
        if (error !== null && typeof error === 'object' && error.name === 'AbortError') throw error;
        throw boardError('NETWORK');
      }
      const contentType = typeof response.headers?.get === 'function' ? response.headers.get('content-type') : null;
      const looksJson = contentType === null || contentType.toLowerCase().includes('json');
      let payload = null;
      if (looksJson) {
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
      }
      if (response.status === 401 || response.status === 403) throw boardError('UNAUTHORIZED');
      if (response.status === 404) throw boardError('UNAVAILABLE');
      if (payload !== null && typeof payload === 'object' && payload.ok === false) {
        const detail = payload.error !== null && typeof payload.error === 'object' ? payload.error : {};
        throw boardError(typeof detail.code === 'string' ? detail.code : 'UNKNOWN', detail);
      }
      if (!response.ok) throw boardError('HTTP', { status: response.status });
      if (contentType !== null && !looksJson) throw boardError('UNAVAILABLE');
      if (payload === null || typeof payload !== 'object' || payload.ok !== true || !Array.isArray(payload.accounts)) {
        throw boardError('BAD_OUTPUT');
      }
      return {
        fetchedAt: typeof payload.fetchedAt === 'string' ? payload.fetchedAt : new Date().toISOString(),
        accounts: payload.accounts,
      };
    }

    function errorMessage(t, error) {
      const code = error !== null && typeof error === 'object' && typeof error.code === 'string' ? error.code : 'UNKNOWN';
      switch (code) {
        case 'NOT_FOUND':
          return t('errorNotFound');
        case 'UNAUTHORIZED':
          return t('errorUnauthorized');
        case 'NETWORK':
          return t('errorNetwork');
        case 'TIMEOUT':
          return t('errorTimeout');
        case 'BAD_OUTPUT':
          return t('errorBadOutput');
        case 'UNAVAILABLE':
        case 'CLOSED':
          return t('errorUnavailable');
        case 'HTTP':
          return t('errorHttp', { status: typeof error.status === 'number' ? error.status : '?' });
        case 'CLI_FAILED':
          return typeof error.exitCode === 'number'
            ? t('errorCliFailedCode', { code: error.exitCode })
            : t('errorCliFailed');
        default:
          return t('errorUnknown');
      }
    }

    function QuotaIcon(props) {
      const size = props !== null && typeof props === 'object' && typeof props.size === 'number' && props.size > 0
        ? props.size
        : 16;
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      },
        h('path', {
          d: 'M6 23a12 12 0 0 1 24 0',
          stroke: 'currentColor',
          strokeWidth: 2.6,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M18 23l6.1-7.9',
          stroke: 'currentColor',
          strokeWidth: 2.6,
          strokeLinecap: 'round',
        }),
        h('circle', { cx: 18, cy: 23, r: 2.2, fill: 'currentColor' }),
      );
    }

    function RefreshIcon(props) {
      return h('svg', {
        className: 'aqb-refreshIcon',
        width: 16,
        height: 16,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
        'data-spinning': props.spinning === true ? 'true' : 'false',
      },
        h('path', {
          d: 'M20 12a8 8 0 0 0-8-8 8.7 8.7 0 0 0-5.8 2.2L4 8',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M4 3.8V8h4.2',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M4 12a8 8 0 0 0 8 8 8.7 8.7 0 0 0 5.8-2.2L20 16',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M20 20.2V16h-4.2',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function QuotaCell(props) {
      const { label, bucket, pending, t } = props;
      const has = bucket !== null && bucket !== undefined;
      const value = has ? formatPercent(bucket.percent) : (pending ? '…' : '—');
      const level = has ? (bucket.disabled ? 'idle' : levelFor(bucket.percent)) : 'none';
      const reset = has && bucket.resetAt !== null ? localDateTime(bucket.resetAt) : null;
      let tip;
      if (has) {
        tip = reset !== null ? t('resetsAt', { time: reset }) : t('noReset');
        if (bucket.disabled) tip = t('notInEffect') + ' · ' + tip;
      } else {
        tip = pending ? undefined : t('noData');
      }
      return h('div', { className: 'aqb-cell', title: tip },
        h('div', { className: 'aqb-cellTop' },
          h('span', { className: 'aqb-cellLabel' }, label),
          has && bucket.disabled ? h('span', { className: 'aqb-flag' }, t('notInEffect')) : null,
        ),
        h('div', { className: 'aqb-cellValue' },
          h('span', { className: 'aqb-number', 'data-level': level }, value),
          has ? h('span', { className: 'aqb-unit', 'aria-hidden': 'true' }, '%') : null,
        ),
        has
          ? h('progress', {
            className: 'aqb-bar',
            'data-level': level,
            max: 100,
            value: bucket.percent,
            'aria-label': label + ': ' + value + '%',
          })
          : h('div', { className: 'aqb-bar', 'aria-hidden': 'true' }),
        has
          ? h('div', { className: 'aqb-reset' }, reset !== null ? t('resetsAt', { time: reset }) : t('noReset'))
          : null,
      );
    }

    function AccountCard(props) {
      const { row, index, pending, t } = props;
      const active = row.active === true;
      const usable = row.status === 'ACTIVE';
      const claude = usable ? row.claude : EMPTY_BUCKETS;
      const gemini = usable ? row.gemini : EMPTY_BUCKETS;
      return h('li', { className: 'aqb-card', 'data-active': active ? 'true' : 'false' },
        h('div', { className: 'aqb-cardHead' },
          h('h2', { className: 'aqb-email', id: 'aqb-email-' + index }, row.email),
          row.tier !== null ? h('span', { className: 'aqb-tier', title: t('tierLabel') }, row.tier) : null,
          active
            ? h('span', { className: 'aqb-active' },
              h('span', { className: 'aqb-activeDot', 'aria-hidden': 'true' }),
              t('active'),
            )
            : null,
        ),
        !usable
          ? h('p', { className: 'aqb-note', 'data-tone': 'error' }, t('accountError', { status: row.status }))
          : null,
        h('div', { className: 'aqb-quotas' },
          h('div', { className: 'aqb-group', role: 'group', 'aria-label': t('claude') + ' · ' + row.email },
            h('h3', { className: 'aqb-groupTitle' }, t('claude')),
            h('div', { className: 'aqb-cells' },
              h(QuotaCell, { key: 'five', label: t('fiveHour'), bucket: claude.fiveHour, pending, t }),
              h(QuotaCell, { key: 'week', label: t('weekly'), bucket: claude.weekly, pending, t }),
            ),
          ),
          h('div', { className: 'aqb-divider', 'aria-hidden': 'true' }),
          h('div', { className: 'aqb-group', role: 'group', 'aria-label': t('gemini') + ' · ' + row.email },
            h('h3', { className: 'aqb-groupTitle' }, t('gemini')),
            gemini.fiveHour === null && gemini.weekly === null && !pending
              ? h('p', { className: 'aqb-note', 'data-tone': 'muted' }, usable ? t('geminiUnavailable') : t('noData'))
              : h('div', { className: 'aqb-cells' },
                h(QuotaCell, { key: 'five', label: t('fiveHour'), bucket: gemini.fiveHour, pending, t }),
                h(QuotaCell, { key: 'week', label: t('weekly'), bucket: gemini.weekly, pending, t }),
              ),
          ),
        ),
      );
    }

    function ErrorBanner(props) {
      return h('div', { className: 'aqb-error', role: 'alert' },
        h('svg', {
          className: 'aqb-errorIcon',
          width: 16,
          height: 16,
          viewBox: '0 0 20 20',
          fill: 'none',
          'aria-hidden': 'true',
          focusable: 'false',
        },
          h('circle', { cx: 10, cy: 10, r: 7.6, stroke: 'currentColor', strokeWidth: 1.6 }),
          h('path', { d: 'M10 5.9v4.7', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
          h('circle', { cx: 10, cy: 13.6, r: 0.95, fill: 'currentColor' }),
        ),
        h('p', { className: 'aqb-errorText' }, props.message),
      );
    }

    function QuotaBoardPage(props) {
      const t = props.t;
      const [state, setState] = React.useState(() => ({
        data: cached,
        refreshing: true,
        error: null,
      }));
      const mounted = React.useRef(true);
      const requestId = React.useRef(0);
      const abortRef = React.useRef(null);

      const load = React.useCallback(() => {
        requestId.current += 1;
        const id = requestId.current;
        const previous = abortRef.current;
        if (previous !== null) {
          try {
            previous.abort();
          } catch {
            // Already aborted.
          }
        }
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        abortRef.current = controller;
        setState((prev) => ({ data: prev.data, refreshing: true, error: null }));
        fetchBoard(controller !== null ? controller.signal : undefined).then(
          (data) => {
            if (mounted.current === false || requestId.current !== id) return;
            cached = data;
            setState({ data, refreshing: false, error: null });
          },
          (error) => {
            if (mounted.current === false || requestId.current !== id) return;
            if (error !== null && typeof error === 'object' && error.name === 'AbortError') return;
            setState((prev) => ({ data: prev.data, refreshing: false, error }));
          },
        );
      }, []);

      React.useEffect(() => {
        mounted.current = true;
        load();
        return () => {
          mounted.current = false;
          requestId.current += 1;
          const controller = abortRef.current;
          abortRef.current = null;
          if (controller !== null) {
            try {
              controller.abort();
            } catch {
              // Already aborted.
            }
          }
        };
      }, [load]);

      React.useEffect(() => {
        if (typeof setInterval !== 'function') return undefined;
        const timer = setInterval(() => {
          load();
        }, 3600000);
        return () => clearInterval(timer);
      }, [load]);

      const rows = buildRows(state.data);
      const pending = state.data === null && state.error === null;
      const fetchedAt = state.data !== null && typeof state.data.fetchedAt === 'string' ? state.data.fetchedAt : null;
      const clock = fetchedAt !== null ? localClock(fetchedAt) : null;
      const stamp = fetchedAt !== null ? localDateTime(fetchedAt) : null;
      const statusText = state.refreshing
        ? t('loading')
        : state.data !== null && state.error === null ? t('loaded') : '';
      const updateText = clock !== null ? t('updatedAt', { time: clock }) : null;

      return h('div', { className: 'aqb-page' },
        h('style', null, STYLES),
        h('div', { className: 'aqb-scroll' },
          h('div', { className: 'aqb-content' },
            h('span', { className: 'aqb-sr', role: 'status', 'aria-live': 'polite' }, statusText),
            h('header', { className: 'aqb-head', 'data-window-drag': '' },
              h('div', { className: 'aqb-heading' },
                h('h1', { className: 'aqb-title' }, t('title')),
                h('p', { className: 'aqb-meta' },
                  h('span', null, t('subtitle', { count: rows.length })),
                  updateText !== null
                    ? h('span', { className: 'aqb-metaItem', title: stamp !== null ? stamp : undefined }, updateText)
                    : null,
                ),
              ),
              h('button', {
                type: 'button',
                className: 'aqb-refresh',
                onClick: load,
                disabled: state.refreshing,
              },
                h(RefreshIcon, { spinning: state.refreshing }),
                h('span', null, state.refreshing ? t('refreshing') : t('refresh')),
              ),
            ),
            state.refreshing
              ? h('progress', { className: 'aqb-loading', 'aria-label': t('refreshProgress') })
              : null,
            state.error !== null ? h(ErrorBanner, { message: errorMessage(t, state.error) }) : null,
            state.data !== null && rows.length === 0
              ? h('p', { className: 'aqb-empty' }, t('empty'))
              : null,
            h('ul', { className: 'aqb-list', 'aria-label': t('accountsLabel') },
              rows.map((row, index) => h(AccountCard, { key: row.email, row, index, pending, t })),
            ),
            h('p', { className: 'aqb-legend' }, t('legend')),
          ),
        ),
      );
    }

    /** Short label shown in the footer: the email's local part. */
    function shortName(email) {
      const at = email.indexOf('@');
      return at > 0 ? email.slice(0, at) : email;
    }

    function formatCountdown(iso, t) {
      if (typeof iso !== 'string') return null;
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return null;
      const diff = date.getTime() - Date.now();
      if (diff <= 0) return t('cdExpired');
      const totalMin = Math.floor(diff / 60000);
      if (totalMin < 1) return t('cdSoon');
      const d = Math.floor(totalMin / 1440);
      const h = Math.floor((totalMin % 1440) / 60);
      const m = totalMin % 60;
      if (d > 0) return t('cdDays', { d, h });
      if (h > 0) return t('cdHours', { h, m });
      return t('cdMinutes', { m });
    }

    function QuotaFooter(props) {
      const t = props.t;
      const wide = props.wide === true;
      const [state, setState] = React.useState(() => ({ data: cached, refreshing: false, error: null }));
      const mounted = React.useRef(true);
      const requestId = React.useRef(0);
      const abortRef = React.useRef(null);

      const load = React.useCallback(() => {
        requestId.current += 1;
        const id = requestId.current;
        const previous = abortRef.current;
        if (previous !== null) {
          try {
            previous.abort();
          } catch {
            // Already aborted.
          }
        }
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        abortRef.current = controller;
        setState((prev) => ({ data: prev.data, refreshing: true, error: null }));
        fetchBoard(controller !== null ? controller.signal : undefined).then(
          (data) => {
            if (mounted.current === false || requestId.current !== id) return;
            cached = data;
            setState({ data, refreshing: false, error: null });
          },
          (error) => {
            if (mounted.current === false || requestId.current !== id) return;
            if (error !== null && typeof error === 'object' && error.name === 'AbortError') return;
            setState((prev) => ({ data: prev.data, refreshing: false, error }));
          },
        );
      }, []);

      React.useEffect(() => {
        mounted.current = true;
        load();
        return () => {
          mounted.current = false;
          requestId.current += 1;
          const controller = abortRef.current;
          abortRef.current = null;
          if (controller !== null) {
            try {
              controller.abort();
            } catch {
              // Already aborted.
            }
          }
        };
      }, [load]);

      React.useEffect(() => {
        if (typeof setInterval !== 'function') return undefined;
        const timer = setInterval(() => {
          load();
        }, 3600000);
        return () => clearInterval(timer);
      }, [load]);

      const [, setTick] = React.useState(0);
      React.useEffect(() => {
        if (!wide || typeof setInterval !== 'function') return undefined;
        const timer = setInterval(() => {
          setTick((n) => (n + 1) % 1000000);
        }, 30000);
        return () => clearInterval(timer);
      }, [wide]);

      if (!wide) return null;
      const rows = buildRows(state.data);
      const pending = state.data === null && state.error === null;
      const updated = state.data !== null && typeof state.data.fetchedAt === 'string' ? localClock(state.data.fetchedAt) : null;
      return h('div', { className: 'aqb-foot' },
        h('style', null, FOOT_STYLES),
        h('div', { className: 'aqb-footHead' },
          h('span', { className: 'aqb-footTitle' }, t('footerTitle')),
          h('span', { className: 'aqb-footTools' },
            updated !== null ? h('span', { className: 'aqb-footTime', title: t('autoRefresh') }, t('updatedAt', { time: updated })) : null,
            h('button', {
              type: 'button',
              className: 'aqb-footRefresh',
              onClick: load,
              disabled: state.refreshing,
              'aria-label': state.refreshing ? t('refreshing') : t('refresh'),
              title: state.refreshing ? t('refreshing') : t('refresh'),
            }, h(RefreshIcon, { spinning: state.refreshing })),
          ),
        ),
        state.error !== null ? h('p', { className: 'aqb-footNote', 'data-tone': 'error' }, t('footerError')) : null,
        state.data !== null && rows.length === 0 && state.error === null
          ? h('p', { className: 'aqb-footNote' }, t('empty'))
          : null,
        h('table', { className: 'aqb-matrix' },
          h('tbody', null,
            rows.map((row) => {
              const usable = row.status === 'ACTIVE';
              const gemini = usable ? row.gemini : EMPTY_BUCKETS;
              const parts = (bucket, win, wtxt) => {
                const has = bucket !== null && bucket !== undefined;
                const level = has ? (bucket.disabled ? 'idle' : levelFor(bucket.percent)) : 'none';
                const text = has ? formatPercent(bucket.percent) + '%' : (pending ? '…' : '—');
                let cd = null;
                let title;
                if (has) {
                  if (bucket.disabled) {
                    cd = t('notInEffect');
                    title = t('notInEffect');
                  } else if (bucket.resetAt !== null) {
                    cd = formatCountdown(bucket.resetAt, t);
                    const full = localDateTime(bucket.resetAt);
                    if (full !== null) title = t('resetsAt', { time: full });
                  } else {
                    cd = t('noReset');
                    title = t('noReset');
                  }
                  if (title === undefined) title = cd;
                }
                return [
                  h('td', { key: win + '-tag', className: 'aqb-mtagcell' },
                    h('span', { className: 'aqb-mtag', 'data-w': win }, wtxt)),
                  h('td', { key: win + '-val', className: 'aqb-mcell aqb-mv', 'data-level': level, title }, text),
                  h('td', { key: win + '-cd', className: 'aqb-mcell aqb-mreset', title }, cd !== null ? cd : ''),
                ];
              };
              const tier = typeof row.tier === 'string' && row.tier !== '' ? row.tier : null;
              const tierShort = tier !== null ? (tier.split(' ').pop() || tier) : null;
              const tierTone = tier !== null && /20/.test(tier) ? '20' : (tier !== null && /5/.test(tier) ? '5' : 'other');
              return h('tr', { key: row.email },
                h('td', { className: 'aqb-mn', title: row.email },
                  h('span', { className: 'aqb-mname' }, shortName(row.email)),
                  tierShort !== null ? h('span', { className: 'aqb-mtier', 'data-t': tierTone, title: tier }, tierShort) : null,
                ),
                ...parts(gemini.fiveHour, '5h', t('tag5h')),
                ...parts(gemini.weekly, 'wk', t('tagWeek')),
              );
            }),
          ),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'antigravity-quota: dictionaries');
        const t = ctx.locale.bind(NS);

        ctx.inject(['layout'], (scoped) => {
          const layout = scoped.layout;
          scoped.effect(() => () => {
            try {
              const activePanelId = layout?.panelInfo?.getSnapshot?.().activePanelId;
              if (activePanelId === PANEL_ID) layout.selectPanel(null);
            } catch {
              // The layout is already gone; the main registration is removed too.
            }
          }, 'antigravity-quota: leave panel on dispose');
        });

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, QuotaBoardPage));

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          locale: NS,
          label: () => t('nav'),
        }, QuotaIcon));

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: PANEL_ID + ':footer',
          order: 10,
          locale: NS,
        }, QuotaFooter));
      },
    };
  },
});
