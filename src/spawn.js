import { spawn, spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { delimiter, join } from 'path';

// Windows 下 npm 全局安装的 claude 是 claude.cmd，不能直接 spawn，
// 必须经 cmd.exe。这里统一处理，且自己给每个参数加引号：
// Node 的 `shell: true` 只是把参数用空格拼起来，带空格的 prompt 会直接被拆断。

const WINDOWS_BATCH_RE = /\.(cmd|bat)$/i;
const CONTROL_CHARS_RE = /[\r\n\0]/;

function isWindows() {
  return process.platform === 'win32';
}

function pathExts() {
  if (!isWindows()) return [''];
  return (process.env.PATHEXT || '.EXE;.CMD;.BAT')
    .split(';')
    .map(s => s.trim())
    .filter(Boolean);
}

// 在 PATH 中查找可执行文件，顺序与 shell 一致（先 .exe 再 .cmd/.bat）
export function resolveExecutable(name) {
  const exts = pathExts();
  for (const dir of (process.env.PATH || '').split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const candidate = join(dir, name + ext);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

export function resolveClaude() {
  return resolveExecutable('claude');
}

// 严格按 cmd.exe 的规则加引号；控制字符直接拒绝，避免命令拼接
export function quoteForCmd(value) {
  const str = String(value);
  if (CONTROL_CHARS_RE.test(str)) {
    throw new Error('参数包含换行或 NUL 字符，已拒绝执行');
  }
  // cmd 里 "" 在被引号包裹的上下文中表示一个字面双引号
  return '"' + str.replace(/"/g, '""') + '"';
}

export function buildWinCommand(command, args) {
  return [command, ...args].map(quoteForCmd).join(' ');
}

// 返回 { command, args, windowsVerbatimArguments }
export function claudeInvocation(extraArgs = []) {
  const resolved = resolveClaude();
  const command = resolved ?? (isWindows() ? 'claude.cmd' : 'claude');

  if (isWindows() && WINDOWS_BATCH_RE.test(command)) {
    return {
      command: process.env.ComSpec || 'cmd.exe',
      // /d 跳过 AutoRun，/s 保留引号规则，/c 执行
      args: ['/d', '/s', '/c', '"' + buildWinCommand(command, extraArgs) + '"'],
      windowsVerbatimArguments: true,
    };
  }

  return { command, args: extraArgs, windowsVerbatimArguments: false };
}

export function spawnClaude(args, options = {}) {
  const { command, args: spawnArgs, windowsVerbatimArguments } = claudeInvocation(args);
  return spawn(command, spawnArgs, { windowsVerbatimArguments, ...options });
}

// 同步执行 `claude --help`（用于识别原生命令）
export function claudeHelpSync(timeoutMs) {
  const { command, args, windowsVerbatimArguments } = claudeInvocation(['--help']);
  return spawnSync(command, args, {
    encoding: 'utf8',
    timeout: timeoutMs,
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
    windowsVerbatimArguments,
  });
}
