import {
  readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync,
  existsSync, statSync, renameSync, copyFileSync, chmodSync,
} from 'fs';
import { join } from 'path';
import { homedir } from 'os';

// 配置目录。CLAUDEM_HOME 可用于测试或多环境隔离。
export const STORE_DIR = (process.env.CLAUDEM_HOME || '').trim() || join(homedir(), '.claudem');
export const META_FILE = join(STORE_DIR, '.meta.json');

const NAME_RE = /^[A-Za-z0-9_-]+$/;
const EXT = '.json';
const BAK_EXT = '.json.bak';

export function isValidConfigName(name) {
  return typeof name === 'string' && NAME_RE.test(name);
}

// 所有对外入口都过这一层：避免 "../../evil" 之类的名字逃出 STORE_DIR
function assertName(name) {
  if (!isValidConfigName(name)) {
    throw new Error(`无效的配置名 "${name}"：只能包含字母、数字、_ 和 -`);
  }
}

export function ensureStoreDir() {
  if (!existsSync(STORE_DIR)) mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
  // 老版本创建的是 0755，这里统一收紧
  try { chmodSync(STORE_DIR, 0o700); } catch {}
}

// 启动时把已有配置文件的权限收紧到 0600（里面通常有 API Token）
export function hardenStore() {
  // 只收紧已存在的目录，`claudem --version` 这类只读调用不应创建 ~/.claudem
  if (!existsSync(STORE_DIR)) return;
  ensureStoreDir();
  let entries = [];
  try { entries = readdirSync(STORE_DIR); } catch { return; }
  for (const f of entries) {
    if (!f.endsWith(EXT)) continue;
    try { chmodSync(join(STORE_DIR, f), 0o600); } catch {}
  }
}

// 原子写：先写临时文件再 rename，避免 Ctrl+C 把唯一一份配置写坏
function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  try {
    renameSync(tmp, file);
  } catch (err) {
    try { unlinkSync(tmp); } catch {}
    throw err;
  }
  try { chmodSync(file, 0o600); } catch {}
}

function readJson(file) {
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function getMeta() {
  if (!existsSync(META_FILE)) return {};
  return readJson(META_FILE) ?? {};
}

function saveMeta(meta) {
  ensureStoreDir();
  writeJsonAtomic(META_FILE, meta);
}

export function getDefault() {
  const name = getMeta().default;
  // 默认配置被删掉后自动失效，不会留下悬空引用
  return isValidConfigName(name) && configExists(name) ? name : null;
}

export function setDefault(name) {
  assertName(name);
  if (!configExists(name)) throw new Error(`配置 "${name}" 不存在`);
  const meta = getMeta();
  meta.default = name;
  saveMeta(meta);
}

export function clearDefault() {
  const meta = getMeta();
  delete meta.default;
  saveMeta(meta);
}

export function listConfigs() {
  ensureStoreDir();
  return readdirSync(STORE_DIR)
    .filter(f => f.endsWith(EXT) && !f.startsWith('.'))
    .map(f => f.slice(0, -EXT.length))
    .filter(isValidConfigName)
    .map(name => {
      const path = getConfigPath(name);
      let model = '—';
      let corrupt = false;
      const data = readJson(path);
      if (data === null) {
        corrupt = true;
        model = '(无效 JSON)';
      } else if (typeof data.model === 'string' && data.model) {
        model = data.model;
      }
      const stat = statSync(path);
      return { name, path, model, corrupt, modified: stat.mtime, size: stat.size };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getConfig(name) {
  assertName(name);
  return readJson(getConfigPath(name));
}

// 原始文本：配置被写坏时还能拿到内容去修
export function readConfigText(name) {
  assertName(name);
  const path = getConfigPath(name);
  if (!existsSync(path)) return null;
  try { return readFileSync(path, 'utf8'); } catch { return null; }
}

export function saveConfig(name, data) {
  assertName(name);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('配置必须是一个 JSON 对象');
  }
  ensureStoreDir();
  const path = getConfigPath(name);
  // 覆盖前留一份备份，误编辑可以找回
  if (existsSync(path)) {
    try { copyFileSync(path, join(STORE_DIR, name + BAK_EXT)); } catch {}
  }
  writeJsonAtomic(path, data);
  return path;
}

export function deleteConfig(name) {
  assertName(name);
  const path = getConfigPath(name);
  if (!existsSync(path)) return false;
  unlinkSync(path);
  try { unlinkSync(join(STORE_DIR, name + BAK_EXT)); } catch {}
  return true;
}

export function configExists(name) {
  return isValidConfigName(name) && existsSync(getConfigPath(name));
}

export function getConfigPath(name) {
  assertName(name);
  return join(STORE_DIR, name + EXT);
}
