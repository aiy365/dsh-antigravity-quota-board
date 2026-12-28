/**
 * Antigravity quota board — Host half.
 *
 * Runs the bundled `agy-usage-all.py` helper, which queries every locally
 * logged-in Antigravity account through the official `agy` CLI, and serves a
 * sanitized snapshot to the Client half at GET /api/antigravity-quota/data
 * through Connection's authenticated `/api` fetch registry. Tokens and raw
 * CLI output never leave the Host.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROUTE_PATH = '/api/antigravity-quota/data';
const CLI_TIMEOUT_MS = 150_000;
const MAX_STDOUT_BYTES = 4 * 1024 * 1024;
const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const USAGE_HELPER = path.join(PLUGIN_DIR, 'agy-usage-all.py');

function findPython() {
  if (process.env.AGY_PYTHON) return process.env.AGY_PYTHON;
  const local = process.env.LOCALAPPDATA;
  const candidates = [];
  if (local) candidates.push(path.join(local, 'Python', 'bin', 'python.exe'));
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return 'python';
}

function tryParseArray(text) {
  try {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Parse the CLI's JSON array. Warnings printed before the JSON are tolerated by
 * falling back to the first `[` through the last `]`.
 */
function parseOutput(text) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  const direct = tryParseArray(text.trim());
  if (direct !== null) return direct;
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end <= start) return null;
  return tryParseArray(text.slice(start, end + 1));
}

function finiteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function clampPercent(value) {
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

function projectBucket(value) {
  if (value === null || typeof value !== 'object') return null;
  let percent = finiteNumber(value.percent);
  if (percent === null) percent = finiteNumber(value.percentage);
  if (percent === null) {
    const fraction = finiteNumber(value.remaining_fraction);
    if (fraction === null) return null;
    percent = fraction * 100;
  }
  const rawReset = typeof value.resetAt === 'string' ? value.resetAt : value.reset_time;
  const resetAt = typeof rawReset === 'string' && rawReset.length <= 64 ? rawReset : null;
  return { percent: clampPercent(percent), resetAt, disabled: value.disabled === true };
}

/**
 * Project the helper's account list down to the fields the board renders,
 * keeping the helper's order and de-duplicating by email.
 */
function projectAccounts(list) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const accounts = [];
  for (const raw of list) {
    if (raw === null || typeof raw !== 'object') continue;
    if (typeof raw.email !== 'string') continue;
    const email = raw.email.trim();
    if (email === '' || email.length > 254) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const ok = raw.ok === true;
    const status = ok ? 'ACTIVE' : 'ERROR';
    const tier = typeof raw.tier === 'string' && raw.tier.trim() !== '' ? raw.tier.trim().slice(0, 32) : null;
    const group = (g) => ({
      fiveHour: projectBucket(g && g.fiveHour ? g.fiveHour : null),
      weekly: projectBucket(g && g.weekly ? g.weekly : null),
    });
    accounts.push({
      email,
      active: raw.active === true,
      status,
      tier,
      claude: group(raw.claude),
      gemini: group(raw.gemini),
    });
  }
  return accounts;
}

function failure(code, status, extra) {
  return { status, body: { ok: false, error: { code, ...extra } } };
}

/**
 * Stop one CLI run. On Windows the helper owns `agy` children, so killing only
 * the helper would leave them running; `taskkill /T` ends the tree.
 */
function terminateChild(child) {
  if (child.exitCode !== null) return;
  if (process.platform === 'win32' && typeof child.pid === 'number') {
    try {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      return;
    } catch {
      // Fall through to the direct kill.
    }
  }
  try {
    child.kill();
  } catch {
    // The process already ended.
  }
}

/**
 * One single-flight data source. Each read after a finished read starts a new
 * CLI run; concurrent reads share the run already in progress.
 */
function createQuotaSource() {
  const children = new Set();
  let running = null;
  let closed = false;

  function run() {
    return new Promise((resolve) => {
      if (closed) {
        resolve(failure('CLOSED', 503));
        return;
      }
      if (!existsSync(USAGE_HELPER)) {
        resolve(failure('NOT_FOUND', 503));
        return;
      }
      let child;
      try {
        child = spawn(findPython(), [USAGE_HELPER], {
          cwd: homedir(),
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
      } catch {
        resolve(failure('CLI_FAILED', 502));
        return;
      }
      children.add(child);
      const chunks = [];
      let bytes = 0;
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        children.delete(child);
        resolve(result);
      };
      const timer = setTimeout(() => {
        terminateChild(child);
        finish(failure('TIMEOUT', 504));
      }, CLI_TIMEOUT_MS);
      child.stdout.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > MAX_STDOUT_BYTES) {
          terminateChild(child);
          finish(failure('BAD_OUTPUT', 502));
          return;
        }
        chunks.push(chunk);
      });
      child.stderr.on('data', () => {
        // Drained so a chatty process cannot block on a full pipe. Diagnostics
        // stay on this machine and are not forwarded to the browser.
      });
      child.on('error', () => {
        finish(failure('CLI_FAILED', 502));
      });
      child.on('close', (code) => {
        if (settled) return;
        if (code !== 0) {
          finish(failure('CLI_FAILED', 502, typeof code === 'number' ? { exitCode: code } : {}));
          return;
        }
        const accounts = projectAccounts(parseOutput(Buffer.concat(chunks).toString('utf8')));
        if (accounts === null) {
          finish(failure('BAD_OUTPUT', 502));
          return;
        }
        finish({ status: 200, body: { ok: true, fetchedAt: new Date().toISOString(), accounts } });
      });
    });
  }

  return {
    read() {
      if (running === null) {
        running = run().finally(() => {
          running = null;
        });
      }
      return running;
    },
    dispose() {
      closed = true;
      for (const child of children) terminateChild(child);
      children.clear();
    },
  };
}

export function apply(ctx) {
  ctx.inject(['connection'], (hostCtx) => {
    const source = createQuotaSource();
    try {
      hostCtx.effect(() => {
        const removeRoute = hostCtx.connection.fetch.register({
          path: ROUTE_PATH,
          methods: ['GET'],
          requestBody: 'buffered',
          fetch: async () => {
            const result = await source.read();
            return new Response(JSON.stringify(result.body), {
              status: result.status,
              headers: {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store',
                'x-content-type-options': 'nosniff',
              },
            });
          },
        });
        return () => {
          try {
            return removeRoute?.();
          } finally {
            source.dispose();
          }
        };
      }, 'antigravity-quota: data endpoint');
    } catch (error) {
      source.dispose();
      throw error;
    }
  });
}

/** Pure helpers exposed for the package's own checks. */
export const __testing = { parseOutput, projectAccounts };
