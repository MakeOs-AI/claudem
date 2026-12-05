import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { STORE_DIR } from './store.js';
import { claudeHelpSync } from './spawn.js';

// 缓存一天。Claude Code 升级后最多一天内仍是旧表，`claudem -- <cmd>` 永远可兜底。
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_FILE = join(STORE_DIR, '.native-cache.json');
const HELP_TIMEOUT_MS = 2000;

// 静态兜底表：即使 claude 不在 PATH 或解析失败也能识别最常见的命令
const STATIC_COMMANDS = new Set([
  'agents', 'attach', 'auth', 'auto-mode', 'doctor', 'gateway', 'import',
  'install', 'logs', 'mcp', 'plugin', 'plugins', 'purge', 'respawn', 'rm',
  'setup-token', 'stop', 'kill', 'ultrareview', 'update', 'upgrade',
]);

let memo = null;

function readCache() {
  if (!existsSync(CACHE_FILE)) return null;
  try {
    const data = JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
    if (!Array.isArray(data.commands) || typeof data.at !== 'number') return null;
    if (Date.now() - data.at > CACHE_TTL_MS) return null;
    return new Set(data.commands);
  } catch {
    return null;
  }
}

function writeCache(commands) {
  try {
    if (!existsSync(STORE_DIR)) mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
    writeFileSync(CACHE_FILE, JSON.stringify({ at: Date.now(), commands: [...commands] }), 'utf8');
  } catch {}
}

// 解析 `claude --help` 输出 "Commands:" 段落中的顶层子命令。
// 段落遇到顶格的非空行（Options: / Examples: 等）即结束。
export function parseNativeCommands(helpText) {
  const found = new Set();
  let inCommands = false;

  for (const line of helpText.split('\n')) {
    if (/^\s*Commands:/.test(line)) { inCommands = true; continue; }
    if (!inCommands) continue;

    // 段落结束：出现顶格的非空行（Options:、Examples: 等）
    if (/^\S/.test(line)) { inCommands = false; continue; }

    // 形如 "  mcp [command]   Configure..." 的条目
    const m = line.match(/^\s{2,}([a-z][a-z0-9-]*)(?=[\s,]|$)/);
    if (m) found.add(m[1]);
  }

  return found;
}

function probeClaude() {
  try {
    const result = claudeHelpSync(HELP_TIMEOUT_MS);
    if (result.error || typeof result.stdout !== 'string') return new Set();
    return parseNativeCommands(result.stdout);
  } catch {
    return new Set();
  }
}

// 返回所有已知的 claude 原生命令（静态表 ∪ 缓存 ∪ 动态探测）
export async function detectNativeCommands() {
  if (memo) return memo;

  const commands = new Set(STATIC_COMMANDS);

  const cached = readCache();
  if (cached) {
    for (const c of cached) commands.add(c);
    memo = commands;
    return memo;
  }

  const probed = probeClaude();
  if (probed.size > 0) {
    for (const c of probed) commands.add(c);
    writeCache(probed);
  }

  memo = commands;
  return memo;
}

export function clearNativeCache() {
  try {
    if (existsSync(CACHE_FILE)) writeFileSync(CACHE_FILE, '{}', 'utf8');
  } catch {}
  memo = null;
}
