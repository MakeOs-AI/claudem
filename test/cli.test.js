import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/claudem.js', import.meta.url));

function makeHome() {
  const home = mkdtempSync(join(tmpdir(), 'claudem-cli-'));
  return home;
}

function run(home, args, input) {
  return spawnSync(process.execPath, [BIN, ...args], {
    env: { ...process.env, CLAUDEM_HOME: home, NO_COLOR: '1', FORCE_COLOR: '0' },
    encoding: 'utf8',
    input,
    timeout: 15000,
  });
}

test('--version 与 package.json 一致', () => {
  const home = makeHome();
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const out = execFileSync(process.execPath, [BIN, '--version'], {
      env: { ...process.env, CLAUDEM_HOME: home },
      encoding: 'utf8',
    }).trim();
    assert.equal(out, pkg.version);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('非 TTY 下 config --list 输出纯文本，不阻塞', () => {
  const home = makeHome();
  try {
    // 先放一个配置，确保走的是表头分支
    execFileSync(process.execPath, ['-e', `
      const fs = require('fs');
      fs.mkdirSync(${JSON.stringify(home)}, { recursive: true });
      fs.writeFileSync(${JSON.stringify(join(home, 'x.json'))}, '{"model":"sonnet"}');
    `]);

    const r = run(home, ['config', '--list'], '');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /NAME/);
    assert.match(r.stdout, /sonnet/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('list --json 输出可被解析的 JSON', () => {
  const home = makeHome();
  try {
    const r = run(home, ['config', '--default', 'missing'], '');
    assert.equal(r.status, 1, '不存在的配置应退出 1');
    assert.match(r.stdout + r.stderr, /不存在/);

    const j = JSON.parse(run(home, ['list', '--json'], '').stdout);
    assert.deepEqual(j, { default: null, configs: [] });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('config --default 不带值不再把默认配置写成 true', () => {
  const home = makeHome();
  try {
    // 无 TTY 时无法交互选择，必须报错退出而不是写入 true
    const r = run(home, ['config', '--default'], '');
    if (r.status === 0) {
      const meta = JSON.parse(readFileSync(join(home, '.meta.json'), 'utf8'));
      assert.notEqual(meta.default, true, '默认配置不能是布尔 true');
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('非法配置名被拒绝，且不会碰到目录外的文件', () => {
  const home = makeHome();
  try {
    const r = run(home, ['config', '--default', '../evil'], '');
    assert.notEqual(r.status, 0);
    const metaPath = join(home, '.meta.json');
    let meta = {};
    try { meta = JSON.parse(readFileSync(metaPath, 'utf8')); } catch {}
    assert.notEqual(meta.default, '../evil');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('env 在未设默认配置时退出 1 并给出提示', () => {
  const home = makeHome();
  try {
    const r = run(home, ['env'], '');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /尚未设置默认配置/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('启动时收紧遗留配置文件的权限', t => {
  if (process.platform === 'win32') {
    t.skip('Windows 无 POSIX 权限位');
    return;
  }
  const home = makeHome();
  try {
    // 先造一个 0644 的配置
    const store = home;
    const file = join(store, 'legacy.json');
    execFileSync(process.execPath, ['-e', `
      const fs = require('fs');
      fs.mkdirSync(${JSON.stringify(store)}, { recursive: true });
      fs.writeFileSync(${JSON.stringify(file)}, '{"model":"x"}');
      fs.chmodSync(${JSON.stringify(file)}, 0o644);
    `]);
    assert.equal(statSync(file).mode & 0o777, 0o644);

    run(home, ['--version'], '');

    assert.equal(statSync(file).mode & 0o777, 0o600);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('config 未知操作与缺少配置名都以非 0 退出', () => {
  const home = makeHome();
  try {
    const bogus = run(home, ['config', 'bogus'], '');
    assert.equal(bogus.status, 1);
    assert.match(bogus.stdout + bogus.stderr, /未知的 config 操作/);

    const noName = run(home, ['config', 'delete'], '');
    assert.equal(noName.status, 1);
    assert.match(noName.stdout + noName.stderr, /需要一个配置名/);

    const missing = run(home, ['config', 'delete', 'nope'], '');
    assert.equal(missing.status, 1);
    assert.match(missing.stdout + missing.stderr, /不存在/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('run 缺配置名时退出 1', () => {
  const home = makeHome();
  try {
    const r = run(home, ['run'], '');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /需要一个配置名/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('未知选项返回非 0（不再被吞成 0）', () => {
  const home = makeHome();
  try {
    const r = run(home, ['--definitely-not-an-option'], '');
    assert.equal(r.status, 1);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
