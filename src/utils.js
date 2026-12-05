import readline from 'readline';
import chalk from 'chalk';

// 读取多行 JSON，输入 END 单独一行结束
export async function readMultilineJSON() {
  console.log(chalk.gray('\n  粘贴 JSON 内容，完成后单独一行输入 END:'));
  console.log(chalk.gray('  ' + '─'.repeat(50)));

  // @inquirer/prompts 结束后 stdin 处于 raw mode + paused 状态，必须先重置
  try {
    if (process.stdin.isTTY && process.stdin.isRaw) {
      process.stdin.setRawMode(false);
    }
  } catch {}
  process.stdin.resume();
  process.stdin.setEncoding('utf8');

  return new Promise((resolve, reject) => {
    // terminal: false 让 readline 以普通流模式读取，不再逐字符拦截
    const rl = readline.createInterface({ input: process.stdin, terminal: false });
    const lines = [];

    rl.on('line', line => {
      if (line.trim().toUpperCase() === 'END') {
        rl.close();
      } else {
        lines.push(line);
      }
    });

    rl.on('close', () => {
      const str = lines.join('\n').trim();
      if (!str) return reject(new Error('未输入内容'));
      try {
        JSON.parse(str);
        resolve(str);
      } catch (e) {
        reject(new Error('JSON 格式无效: ' + e.message));
      }
    });

    // Ctrl+C：交回上层统一处理，避免终端停在 raw mode
    rl.on('SIGINT', () => {
      const err = new Error('已取消');
      err.name = 'ExitPromptError';
      reject(err);
      rl.close();
    });

    rl.on('error', reject);
  });
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// 通过点路径读取嵌套值：getByPath({a:{b:1}}, 'a.b') => 1
export function getByPath(obj, path) {
  return path.split('.').reduce((o, k) => (o != null ? o[k] : undefined), obj);
}

// 直接赋值 "__proto__" 会改原型而不是写字段，这里统一用 defineProperty
function assign(obj, key, value) {
  Object.defineProperty(obj, key, {
    value, writable: true, enumerable: true, configurable: true,
  });
}

// 通过点路径设置嵌套值（不修改原对象）
export function setByPath(obj, path, value) {
  const keys = path.split('.');
  if (keys.some(k => !k)) throw new Error(`非法字段路径: ${path}`);

  const result = { ...obj };
  let curr = result;
  for (let i = 0; i < keys.length - 1; i++) {
    const next = curr[keys[i]];
    const child = isPlainObject(next) ? { ...next } : {};
    assign(curr, keys[i], child);
    curr = child;
  }
  assign(curr, keys[keys.length - 1], value);
  return result;
}

// 智能解析值：JSON 优先，fallback 到字符串
export function parseValue(str) {
  try { return JSON.parse(str); } catch { return str; }
}

// 2026-12-05 15:47（纯数字，表格对得齐，不受 CJK 宽度影响）
export function formatTime(date) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} `
    + `${p(date.getHours())}:${p(date.getMinutes())}`;
}
