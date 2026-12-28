// Packaging, Host-pure-helper and repository-hygiene checks for
// dsh-antigravity-quota-board.
// Run with: node tests/unit.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG_NAME = 'dsh-antigravity-quota-board';

let passed = 0;
let skipped = 0;

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

function read(rel) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

const pkg = JSON.parse(read('package.json'));

check('package manifest', () => {
  assert.equal(pkg.name, PKG_NAME);
  assert.equal(typeof pkg.version, 'string');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml');
  assert.equal(pkg.exports?.['.'], './index.js');
  assert.equal(pkg.exports?.['./client'], './client.js');
  assert.equal(pkg.exports?.['./icon'], './icon.svg');
  assert.equal(pkg.exports?.['./package.json'], './package.json');
});

check('package files are present', () => {
  assert.ok(Array.isArray(pkg.files) && pkg.files.length > 0);
  for (const file of pkg.files) {
    assert.ok(existsSync(path.join(ROOT, file)), `missing packaged file: ${file}`);
  }
  assert.ok(pkg.files.includes('agy-usage-all.py'), 'helper script must be packaged');
});

check('cordis patch points at this package', () => {
  const patch = read('cordis.patch.yml');
  assert.match(patch, /insert:/);
  assert.match(patch, new RegExp(PKG_NAME));
});

check('index.js and client.js pass node --check', () => {
  for (const file of ['index.js', 'client.js']) {
    const result = spawnSync(process.execPath, ['--check', path.join(ROOT, file)], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, `${file}: ${result.stderr}`);
  }
});

const host = await import(pathToFileURL(path.join(ROOT, 'index.js')).href);
const { parseOutput, projectAccounts } = host.__testing;

check('parseOutput accepts a bare JSON array', () => {
  const out = parseOutput('[{"email":"a@example.com","ok":true}]');
  assert.deepEqual(out, [{ email: 'a@example.com', ok: true }]);
});

check('parseOutput tolerates warnings around the JSON array', () => {
  const out = parseOutput('warning: token expires soon\n[{"email":"a@example.com"}]\nbye');
  assert.deepEqual(out, [{ email: 'a@example.com' }]);
});

check('parseOutput rejects non-array and garbage output', () => {
  assert.equal(parseOutput('{"email":"a@example.com"}'), null);
  assert.equal(parseOutput('not json at all'), null);
  assert.equal(parseOutput(''), null);
  assert.equal(parseOutput(null), null);
});

check('projectAccounts keeps every account in helper order', () => {
  const out = projectAccounts([
    { email: ' first@example.com ', active: true, ok: true },
    { email: 'second@example.com', ok: true },
    { email: 'third@example.com', ok: false },
  ]);
  assert.deepEqual(out.map((a) => a.email), [
    'first@example.com',
    'second@example.com',
    'third@example.com',
  ]);
});

check('projectAccounts maps status, tier, buckets and active', () => {
  const [account] = projectAccounts([{
    email: 'Alice@Example.com',
    active: true,
    ok: true,
    tier: 'ULTRA 20x',
    gemini: {
      fiveHour: { percent: 91.2, resetAt: '2026-12-28T11:45:59Z', disabled: false },
      weekly: { remaining_fraction: 0.34, resetAt: 'not a date'.repeat(10), disabled: true },
    },
    claude: {
      fiveHour: null,
      weekly: { percent: 0, disabled: false },
    },
  }]);
  assert.equal(account.email, 'Alice@Example.com');
  assert.equal(account.status, 'ACTIVE');
  assert.equal(account.active, true);
  assert.equal(account.tier, 'ULTRA 20x');
  assert.deepEqual(account.gemini.fiveHour, {
    percent: 91.2,
    resetAt: '2026-12-28T11:45:59Z',
    disabled: false,
  });
  assert.deepEqual(account.gemini.weekly, { percent: 34, resetAt: null, disabled: true });
  assert.equal(account.claude.fiveHour, null);
  assert.deepEqual(account.claude.weekly, { percent: 0, resetAt: null, disabled: false });
});

check('projectAccounts clips percentages and caps tier length', () => {
  const [account] = projectAccounts([{
    email: 'clamp@example.com',
    ok: true,
    tier: 'X'.repeat(80),
    gemini: {
      fiveHour: { percent: 140 },
      weekly: { percent: -5 },
    },
  }]);
  assert.equal(account.gemini.fiveHour.percent, 100);
  assert.equal(account.gemini.weekly.percent, 0);
  assert.equal(account.tier.length, 32);
});

check('projectAccounts marks failed accounts and skips invalid entries', () => {
  const out = projectAccounts([
    null,
    'nope',
    { email: 42 },
    { email: '   ' },
    { email: 'dup@example.com', ok: true },
    { email: 'DUP@example.com', ok: true },
    { email: 'broken@example.com', ok: false, error: 'boom' },
  ]);
  assert.deepEqual(out.map((a) => a.email), ['dup@example.com', 'broken@example.com']);
  assert.equal(out[1].status, 'ERROR');
  assert.equal(out[1].tier, null);
  assert.deepEqual(out[1].gemini, { fiveHour: null, weekly: null });
  assert.equal(projectAccounts(null), null);
});

check('repository contains no old package ids, personal emails or OAuth secrets', () => {
  const scan = [
    'index.js',
    'client.js',
    'agy-usage-all.py',
    'package.json',
    'cordis.patch.yml',
    'locale/zh.json',
    'locale/en.json',
    'README.md',
    'icon.svg',
  ];
  for (const file of scan) {
    const text = read(file);
    assert.doesNotMatch(text, /@dsh-local\/view-/, `${file} still references the old package name`);
    assert.doesNotMatch(text, /@gmail\.com/i, `${file} contains a Gmail address`);
    assert.doesNotMatch(text, /GOCSPX-/, `${file} looks like it contains an OAuth client secret`);
  }
});

check('client does not hardcode any account list', () => {
  const client = read('client.js');
  assert.doesNotMatch(client, /INITIAL_ACCOUNTS/);
  assert.doesNotMatch(client, /FOOTER_NAMES/);
  assert.match(client, /payload\.accounts/);
});

check('agy-usage-all.py has no personal identifiers', () => {
  const helper = read('agy-usage-all.py');
  assert.doesNotMatch(helper, /@gmail\.com/i);
  assert.doesNotMatch(helper, /@icloud\.com|@outlook\.com|@qq\.com/i);
});

check('agy-usage-all.py forces file token storage and disables the shared server', () => {
  const helper = read('agy-usage-all.py');
  assert.match(helper, /AGY_CLI_FORCE_FILE_TOKEN_STORAGE/);
  assert.match(helper, /--no-server/);
});

const python = process.env.AGY_PYTHON
  || ['python', 'python3', 'py'].find((cmd) => {
    const result = spawnSync(cmd, ['--version'], { encoding: 'utf8' });
    return result.status === 0;
  });

if (python) {
  check('agy-usage-all.py compiles', () => {
    const result = spawnSync(python, ['-m', 'py_compile', path.join(ROOT, 'agy-usage-all.py')], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
  check('agy-usage-all.py exposes expected entry points', () => {
    const result = spawnSync(python, ['-c', [
      'import importlib.util, sys',
      `spec = importlib.util.spec_from_file_location("agy_usage_all", r"${path.join(ROOT, 'agy-usage-all.py')}")`,
      'mod = importlib.util.module_from_spec(spec)',
      'spec.loader.exec_module(mod)',
      'assert callable(mod.discover_accounts)',
      'assert callable(mod.fetch_one)',
      'assert callable(mod.run_usage)',
      'print("ok")',
    ].join('\n')], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /ok/);
  });
} else {
  skipped += 1;
  console.log('skip - python not found; set AGY_PYTHON to run the helper checks');
}

// Keep directory listings from failing on empty dirs in older toolchains.
for (const dir of ['locale', 'tests']) {
  assert.ok(statSync(path.join(ROOT, dir)).isDirectory());
  assert.ok(readdirSync(path.join(ROOT, dir)).length > 0);
}

console.log(`\n${passed} passed, ${skipped} skipped`);
