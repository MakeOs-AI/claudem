import { select, input, confirm } from '@inquirer/prompts';
import chalk from 'chalk';
import {
  listConfigs, getConfig, saveConfig, deleteConfig, readConfigText,
  configExists, getConfigPath, getDefault, setDefault, clearDefault,
  isValidConfigName,
} from './store.js';
import { readMultilineJSON, getByPath, setByPath, parseValue, isPlainObject, formatTime } from './utils.js';
import { runGuidedCreate } from './guided.js';
import { editTree } from './tree-editor.js';
import { spawnClaude as spawnClaudeProcess } from './spawn.js';

// ─── 入口：claudem config ──────────────────────────────────────────────────────

// 交互式 prompt 在非 TTY 下会挂起或直接抛错，这里提前给出可操作的提示
function requireInteractive(action) {
  if (process.stdin.isTTY && process.stdout.isTTY) return;
  console.error(chalk.red(`\n  ${action}需要交互式终端`));
  console.error(chalk.gray('  非交互环境可用：'));
  console.error(chalk.gray('    claudem list --json                 以 JSON 列出配置'));
  console.error(chalk.gray('    claudem config --default <name>     设置默认配置'));
  console.error(chalk.gray('    claudem config --delete <name>      删除配置\n'));
  process.exit(1);
}

export async function configCommand(opts) {
  // 位置参数写法：claudem config list / create / edit <name> / delete <name> / default <name>
  const actions = {
    list: () => handleList(),
    create: () => handleCreate(),
    edit: () => handleEdit(opts.name ?? null),
    delete: () => opts.name ? handleDelete(opts.name, opts.yes) : missingName('delete'),
    default: () => handleSetDefault(opts.name ?? null),
  };
  if (opts.action) {
    if (!actions[opts.action]) {
      console.error(chalk.red(`\n  未知的 config 操作 "${opts.action}"`));
      console.error(chalk.gray('  可用: list | create | edit | delete | default\n'));
      process.exit(1);
    }
    return actions[opts.action]();
  }

  // 选项写法。commander 的 `--default [name]` 在缺省时会给出布尔 true，必须显式区分
  if (opts.list)           return handleList();
  if (opts.create)         return handleCreate();
  if (opts.edit !== undefined) return handleEdit(opts.edit === true ? null : opts.edit);
  if (opts.delete !== undefined) return handleDelete(opts.delete, opts.yes);
  if (opts.default !== undefined) return handleSetDefault(opts.default === true ? null : opts.default);
  return handleList();
}

function missingName(action) {
  console.error(chalk.red(`\n  claudem config ${action} 需要一个配置名`));
  console.error(chalk.gray(`  例如: claudem config ${action} gpt\n`));
  process.exit(1);
}

// ─── List ──────────────────────────────────────────────────────────────────────

async function handleList() {
  const configs = listConfigs();
  const defaultName = getDefault();

  if (configs.length === 0) {
    console.log(chalk.yellow('\n  暂无配置文件'));
    console.log(chalk.gray('  使用 claudem config --create 创建第一个\n'));
    return;
  }

  // 非 TTY（管道、CI、脚本）时输出纯文本，不进入交互选择
  if (!process.stdout.isTTY || !process.stdin.isTTY) {
    printPlainList(configs, defaultName);
    return;
  }

  requireInteractive('交互式列表');

  const nameWidth = Math.max(...configs.map(c => c.name.length), 6);
  const header = '  ' + '  ' + 'NAME'.padEnd(nameWidth + 2) + 'MODEL'.padEnd(30) + 'MODIFIED';
  console.log('\n' + chalk.gray(header));
  console.log(chalk.gray('  ' + '─'.repeat(2 + nameWidth + 2 + 30 + 18)));

  const selected = await select({
    message: '选择配置查看详情',
    choices: configs.map(c => ({
      name:
        (c.name === defaultName ? chalk.yellow('★ ') : '  ') +
        chalk.bold(c.name.padEnd(nameWidth + 2)) +
        (c.corrupt ? chalk.red(c.model.padEnd(30)) : chalk.gray(c.model.padEnd(30))) +
        chalk.gray(formatTime(c.modified)),
      value: c.name,
    })),
    pageSize: 15,
  });

  await showConfigDetail(selected);
}

// `claudem config list --json` 给脚本用
export function listCommandAsJson() {
  const configs = listConfigs();
  const defaultName = getDefault();
  return {
    default: defaultName,
    configs: configs.map(c => ({
      name: c.name,
      model: c.corrupt ? null : c.model,
      path: c.path,
      isDefault: c.name === defaultName,
      corrupt: c.corrupt,
      modified: c.modified.toISOString(),
    })),
  };
}

// `claudem list` 用：无论是否 TTY 都输出纯文本
export function printConfigList() {
  const configs = listConfigs();
  if (configs.length === 0) {
    console.log(chalk.yellow('\n  暂无配置文件'));
    console.log(chalk.gray('  使用 claudem config --create 创建第一个\n'));
    return;
  }
  printPlainList(configs, getDefault());
}

function printPlainList(configs, defaultName) {
  const nameWidth = Math.max(...configs.map(c => c.name.length), 6);
  console.log('  ' + 'NAME'.padEnd(nameWidth + 2) + 'MODEL'.padEnd(30) + 'MODIFIED');
  for (const c of configs) {
    console.log(
      '  ' +
      (c.name === defaultName ? '★ ' : '  ') +
      c.name.padEnd(nameWidth + 2) +
      c.model.padEnd(30) +
      formatTime(c.modified)
    );
  }
}

const SECRET_KEY_RE = /(TOKEN|SECRET|API_?KEY|PASSWORD|CREDENTIAL)/i;

// 打码：sk-ant-xxxx...wxyz → sk-a******wxyz
export function maskSecret(value) {
  const str = String(value);
  if (str.length <= 10) return '******';
  return str.slice(0, 4) + '******' + str.slice(-4);
}

function redactForDisplay(data) {
  if (!isPlainObject(data)) return data;
  const out = { ...data };
  if (isPlainObject(out.env)) {
    out.env = { ...out.env };
    for (const [k, v] of Object.entries(out.env)) {
      if (SECRET_KEY_RE.test(k) && typeof v === 'string' && v) out.env[k] = maskSecret(v);
    }
  }
  return out;
}

async function showConfigDetail(name, showSecrets = false) {
  const data = getConfig(name);
  if (!data) {
    const raw = readConfigText(name);
    if (raw === null) { console.log(chalk.red(`\n  配置 "${name}" 不存在\n`)); return; }
    console.log(chalk.red(`\n  配置 "${name}" 不是合法 JSON 对象，原始内容如下：\n`));
    console.log(raw.split('\n').map(l => '  ' + l).join('\n'));
    console.log(chalk.gray(`\n  文件: ${getConfigPath(name)}`));
    console.log(chalk.gray('  可用 claudem config --edit ' + name + ' 重新粘贴内容修复\n'));
    return;
  }

  console.log(chalk.cyan(`\n  Config: ${chalk.bold(name)}`));
  console.log(chalk.gray('  ' + '─'.repeat(50)));
  const shown = showSecrets ? data : redactForDisplay(data);
  console.log(JSON.stringify(shown, null, 2).split('\n').map(l => '  ' + l).join('\n'));
  if (!showSecrets && JSON.stringify(shown) !== JSON.stringify(data)) {
    console.log(chalk.gray('\n  （含 token 的字段已打码，claudem config --edit '
      + name + ' 中用 claudem config list --json 不会打码——如需明文请看配置文件本身）'));
  }
  console.log();

  const isDefault = getDefault() === name;
  const action = await select({
    message: '操作',
    choices: [
      { name: '🚀  启动 Claude', value: 'launch' },
      { name: isDefault ? '☆ 取消默认' : '★ 设为默认', value: 'default' },
      { name: '✏️   编辑',        value: 'edit' },
      { name: '🗑️   删除',        value: 'delete' },
      { name: '← 返回',          value: 'back' },
    ],
  });

  if (action === 'launch')       await launchConfig(name, []);
  else if (action === 'default') await handleSetDefault(name);
  else if (action === 'edit')    await handleEdit(name);
  else if (action === 'delete')  await handleDelete(name);
}

// ─── Create ────────────────────────────────────────────────────────────────────

async function handleCreate() {
  requireInteractive('创建配置');
  let name;
  while (true) {
    name = (await input({
      message: '配置名称:',
      validate: v => {
        if (!v.trim()) return '名称不能为空';
        if (!isValidConfigName(v.trim())) return '只能包含字母、数字、_ 和 -';
        return true;
      },
    })).trim();

    if (configExists(name)) {
      const overwrite = await confirm({ message: `"${name}" 已存在，覆盖？`, default: false });
      if (overwrite) break;
    } else {
      break;
    }
  }

  const mode = await select({
    message: '创建方式',
    choices: [
      { name: '粘贴完整 JSON', value: 'paste' },
      { name: '逐项填写',      value: 'guided' },
    ],
  });

  const configData = mode === 'paste' ? await retryJSON() : await runGuidedCreate();
  if (!configData) return;

  saveConfig(name, configData);
  console.log(chalk.green(`\n  ✓ 配置 "${name}" 已创建\n`));
}

// ─── Edit ──────────────────────────────────────────────────────────────────────

async function handleEdit(name) {
  if (!name) {
    requireInteractive('选择要编辑的配置');
    const configs = listConfigs();
    if (configs.length === 0) { console.log(chalk.yellow('\n  暂无配置文件\n')); return; }
    name = await select({
      message: '选择要编辑的配置',
      choices: configs.map(c => ({
        name: c.corrupt ? `${c.name} ${chalk.red('(无效 JSON)')}` : c.name,
        value: c.name,
      })),
    });
  }

  const current = getConfig(name);
  if (!current) {
    // 文件存在但内容坏了：只允许整体替换，别的东西都读不出来
    if (readConfigText(name) !== null) {
      console.log(chalk.yellow(`\n  配置 "${name}" 不是合法 JSON 对象，只能整体替换`));
      const newData = await retryJSON();
      if (!newData) return;
      saveConfig(name, newData);
      console.log(chalk.green(`\n  ✓ 配置 "${name}" 已修复\n`));
      return;
    }
    console.log(chalk.red(`\n  配置 "${name}" 不存在\n`));
    return;
  }

  requireInteractive('编辑配置');
  const mode = await select({
    message: '编辑方式',
    choices: [
      { name: '🌲 树形导航',      value: 'tree' },
      { name: '✏️  修改单个字段', value: 'field' },
      { name: '📋 替换完整 JSON', value: 'replace' },
      { name: chalk.gray('← 返回'), value: '__back__' },
    ],
  });

  if (mode === '__back__') return;

  if (mode === 'tree')       await editTree(name, current);
  else if (mode === 'field') await editField(name, current);
  else                       await replaceJSON(name, current);
}

async function editField(name, current) {
  const fieldPath = (await input({
    message: '字段路径 (如 model 或 permissions.allow):',
    validate: v => v.trim() ? true : '不能为空',
  })).trim();

  const currentValue = getByPath(current, fieldPath);
  console.log(chalk.gray(`  当前值: ${JSON.stringify(currentValue ?? '(不存在)')}`));

  const newValueStr = await input({
    message: '新值 (普通字符串直接输入；数组/对象/布尔/数字 请输入 JSON):',
  });

  const newValue = parseValue(newValueStr);
  saveConfig(name, setByPath(current, fieldPath, newValue));
  console.log(chalk.green(`\n  ✓ ${fieldPath} → ${JSON.stringify(newValue)}\n`));
}

async function replaceJSON(name, current) {
  console.log(chalk.gray('\n  当前配置:'));
  console.log(JSON.stringify(redactForDisplay(current), null, 2)
    .split('\n').map(l => chalk.gray('  ' + l)).join('\n'));

  const newData = await retryJSON();
  if (!newData) return;
  saveConfig(name, newData);
  console.log(chalk.green(`\n  ✓ 配置 "${name}" 已更新\n`));
}

// ─── Delete ────────────────────────────────────────────────────────────────────

async function handleDelete(name, assumeYes = false) {
  if (!isValidConfigName(name)) {
    console.log(chalk.red(`\n  无效的配置名 "${name}"：只能包含字母、数字、_ 和 -\n`));
    process.exitCode = 1;
    return;
  }
  if (!configExists(name)) {
    console.log(chalk.red(`\n  配置 "${name}" 不存在\n`));
    process.exitCode = 1;
    return;
  }
  if (!assumeYes) {
    requireInteractive('删除配置');
    const ok = await confirm({ message: `确认删除配置 "${name}"？`, default: false });
    if (!ok) return;
  }
  if (getDefault() === name) clearDefault();
  deleteConfig(name);
  console.log(chalk.green(`\n  ✓ 已删除配置 "${name}"\n`));
}

async function handleSetDefault(name) {
  if (name === null) {
    requireInteractive('选择默认配置');
    const configs = listConfigs();
    if (configs.length === 0) { console.log(chalk.yellow('\n  暂无配置文件\n')); return; }
    name = await select({
      message: '选择设为默认的配置',
      choices: configs.map(c => ({ name: c.name, value: c.name })),
    });
  }

  if (!isValidConfigName(name)) {
    console.log(chalk.red(`\n  无效的配置名 "${name}"：只能包含字母、数字、_ 和 -\n`));
    process.exitCode = 1;
    return;
  }
  if (!configExists(name)) {
    console.log(chalk.red(`\n  配置 "${name}" 不存在，无法设为默认\n`));
    process.exitCode = 1;
    return;
  }

  setDefault(name);
  console.log(chalk.green(`\n  ✓ "${name}" 已设为默认配置\n`));
}

// ─── Launch ────────────────────────────────────────────────────────────────────

export async function launchConfig(name, extraArgs) {
  if (!configExists(name)) {
    console.log(chalk.red(`\n  配置 "${name}" 不存在`));
    console.log(chalk.gray('  使用 claudem config --list 查看所有配置'));
    console.log(chalk.gray('  如果是 Claude Code 原生命令，请用 claudem -- <命令>（如 claudem -- mcp list）\n'));
    process.exit(1);
  }

  const settingsPath = getConfigPath(name);
  spawnClaude(['--settings', settingsPath, ...extraArgs]);
}

// 直接执行 claude，不附加 --settings（用于原生顶层命令与透传）
export function spawnClaude(args) {
  console.log(chalk.gray(`\n  → claude ${args.join(' ')}\n`));

  let child;
  try {
    child = spawnClaudeProcess(args, { stdio: 'inherit', windowsHide: false });
  } catch (err) {
    console.error(chalk.red('  无法启动 claude: ' + err.message));
    process.exit(1);
  }

  child.on('error', err => {
    console.error(chalk.red('  无法启动 claude: ' + err.message));
    console.error(chalk.gray('  请确认 Claude Code 已安装并在 PATH 中：claude --version'));
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code ?? 0);
  });
  return child;
}

// ─── 工具函数 ──────────────────────────────────────────────────────────────────

async function retryJSON() {
  while (true) {
    let parsed;
    try {
      const str = await readMultilineJSON();
      parsed = JSON.parse(str);
    } catch (e) {
      if (e.name === 'ExitPromptError') throw e;
      console.log(chalk.red(`\n  ✗ ${e.message}`));
      const retry = await confirm({ message: '重新输入？', default: true });
      if (!retry) return null;
      continue;
    }
    if (!isPlainObject(parsed)) {
      console.log(chalk.red('\n  ✗ 配置必须是一个 JSON 对象（形如 { ... }）'));
      const retry = await confirm({ message: '重新输入？', default: true });
      if (!retry) return null;
      continue;
    }
    return parsed;
  }
}
