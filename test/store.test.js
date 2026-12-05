import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, rmSync, existsSync, readFileSync, readdirSync,
  writeFileSync, mkdirSync, statSync, chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'claudem-store-'));
process.env.CLAUDEM_HOME = home;
const store = await import('../src/store.js');

test.after(() => rmSync(home, { recursive: true, force: true }));

test('isValidConfigName 只接受安全字符', () => {
  for (const ok of ['gpt', 'cc1', 'my_config', 'a-b', 'A1']) {
    assert.equal(store.isValidConfigName(ok), true, ok);
  }
  for (const bad of ['../evil', 'a/b', 'a.b', '', ' ', 'x y', 'x&y', 'x|y', null, undefined, 42]) {
    assert.equal(store.isValidConfigName(bad), false, String(bad));
  }
});

test('saveConfig/getConfig 往返，且权限为 0600 / 目录 0700', t => {
  store.saveConfig('cc1', { model: 'opus' });
  assert.deepEqual(store.getConfig('cc1'), { model: 'opus' });

  if (process.platform === 'win32') {
    t.diagnostic('Windows 上不校验 POSIX 权限位');
    return;
  }
  const file = store.getConfigPath('cc1');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(statSync(store.STORE_DIR).mode & 0o777, 0o700);
});

test('拒绝路径穿越与非法名', () => {
  assert.throws(() => store.saveConfig('../../evil', { a: 1 }), /无效的配置名/);
  assert.throws(() => store.getConfig('../evil'), /无效的配置名/);
  assert.throws(() => store.deleteConfig('../evil'), /无效的配置名/);
  assert.throws(() => store.getConfigPath('../evil'), /无效的配置名/);
  assert.equal(store.configExists('../evil'), false);
  // 目录外不应有任何文件被创建
  assert.equal(existsSync(join(home, 'evil.json')), false);
});

test('只接受 JSON 对象作为配置内容', () => {
  for (const bad of [null, [], 'str', 42]) {
    assert.throws(() => store.saveConfig('bad', bad), /JSON 对象/);
  }
});

test('覆盖保存时保留 .bak 备份', () => {
  store.saveConfig('bk', { model: 'v1' });
  store.saveConfig('bk', { model: 'v2' });
  const bak = join(store.STORE_DIR, 'bk.json.bak');
  assert.equal(existsSync(bak), true);
  assert.deepEqual(JSON.parse(readFileSync(bak, 'utf8')), { model: 'v1' });
  assert.deepEqual(store.getConfig('bk'), { model: 'v2' });
});

test('写入是原子的：不残留 .tmp 文件', () => {
  store.saveConfig('atomic', { a: 1 });
  const tmps = readdirSync(store.STORE_DIR).filter(f => f.includes('.tmp'));
  assert.deepEqual(tmps, []);
});

test('setDefault 校验存在性，默认配置被删除后自动失效', () => {
  store.saveConfig('def', { model: 'x' });
  assert.throws(() => store.setDefault('nope'), /不存在/);
  assert.throws(() => store.setDefault('../evil'), /无效的配置名/);

  store.setDefault('def');
  assert.equal(store.getDefault(), 'def');

  store.deleteConfig('def');
  assert.equal(store.getDefault(), null, '悬空默认值应返回 null');
});

test('deleteConfig 返回 false 表示不存在，并清理备份', () => {
  assert.equal(store.deleteConfig('missing'), false);
  store.saveConfig('del', { a: 1 });
  store.saveConfig('del', { a: 2 });
  assert.equal(store.deleteConfig('del'), true);
  assert.equal(existsSync(join(store.STORE_DIR, 'del.json.bak')), false);
});

test('listConfigs 标记损坏文件并跳过隐藏文件', () => {
  store.saveConfig('ok', { model: 'sonnet' });
  writeFileSync(join(store.STORE_DIR, 'broken.json'), '{ not json', 'utf8');
  writeFileSync(join(store.STORE_DIR, '.meta.json'), '{"default":"ok"}', 'utf8');

  const configs = store.listConfigs();
  const byName = Object.fromEntries(configs.map(c => [c.name, c]));

  assert.equal(byName.ok.model, 'sonnet');
  assert.equal(byName.broken.corrupt, true);
  assert.equal(byName['.meta'], undefined);
});

test('hardenStore 把老版本遗留的 0644 文件收紧到 0600', t => {
  if (process.platform === 'win32') {
    t.skip('Windows 无 POSIX 权限位');
    return;
  }
  const path = join(store.STORE_DIR, 'legacy.json');
  mkdirSync(store.STORE_DIR, { recursive: true });
  writeFileSync(path, '{"model":"legacy"}', 'utf8');
  chmodSync(path, 0o644);

  store.hardenStore();
  assert.equal(statSync(path).mode & 0o777, 0o600);
});
