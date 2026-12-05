#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { readFileSync } from 'fs';
import { configCommand, launchConfig, spawnClaude, listCommandAsJson, printConfigList } from '../src/config-cmd.js';
import { getDefault, configExists, hardenStore, getConfigPath } from '../src/store.js';
import { detectNativeCommands, clearNativeCache } from '../src/native.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// 启动时把已有配置文件的权限收紧到 0600（老版本创建的是 0644）
hardenStore();

// Ctrl+C：菜单界面优雅退出；子进程运行期间由子进程自己处理
let childRunning = false;
process.on('SIGINT', () => {
  if (childRunning) return;
  console.log(chalk.gray('\n\n  已退出\n'));
  process.exit(0);
});

const rawArgs = process.argv.slice(2);

// claudem 自己的子命令（优先级高于配置名与原生命令）
const SUBCOMMANDS = new Set(['config', 'list', 'env', 'cache']);

// claudem 自己的选项（不能透传给 claude）
const OWN_FLAGS = new Set(['--help', '-h', '--version', '-V']);

async function run() {
  const first = rawArgs[0];
  childRunning = true;

  // claudem -- <args>：强制透传给 claude（适用于新增命令或与配置重名）
  if (first === '--') {
    const rest = rawArgs.slice(1);
    if (rest.length === 0) await runCli();
    else spawnClaude(rest);
    return;
  }

  if (first === 'help') {
    await runCli([process.argv[0], process.argv[1], '--help']);
    return;
  }

  // claudem run <name> [args]：配置名与 claudem 自己的子命令重名时的逃生口
  if (first === 'run') {
    const [name, ...rest] = rawArgs.slice(1);
    if (!name) {
      console.error(chalk.red('\n  claudem run 需要一个配置名'));
      console.error(chalk.gray('  例如: claudem run list --continue\n'));
      process.exit(1);
    }
    await launchConfig(name, rest);
    return;
  }

  if (first && !first.startsWith('-')) {
    if (SUBCOMMANDS.has(first)) {
      await runCli();
    } else if (configExists(first)) {
      await launchConfig(first, rawArgs.slice(1));
    } else if (await isNativeCommand(first)) {
      spawnClaude(rawArgs);
    } else {
      // 既不是配置也不是原生命令：报错并给出最接近的候选
      launchConfig(first, rawArgs.slice(1));
    }
    return;
  }

  // 以 - 开头：claudem 自己的 help/version 交给 commander，
  // 其它情况（-p、--continue、--model ...）有默认配置就透传过去
  if (first && !OWN_FLAGS.has(first)) {
    const def = getDefault();
    if (def) {
      await launchConfig(def, rawArgs);
      return;
    }
  }

  await runCli();
}

// ─── 原生命令识别 ─────────────────────────────────────────────────────────────
// 静态表覆盖最常用的命令；表外的（新版本新增）交给 `claude --help` 动态解析。

async function isNativeCommand(word) {
  const dynamic = await detectNativeCommands();
  return dynamic.has(word);
}

async function runCli(argv = process.argv) {
  childRunning = false;

  const program = new Command();

  program
    .name('claudem')
    .description('Claude Code 配置管理器')
    .version(pkg.version);

  program
    .command('config')
    .description('管理配置文件')
    .argument('[action]', 'list | create | edit | delete | default')
    .argument('[name]', '配置名（edit / delete / default 用）')
    .option('--list',           '列出所有配置（交互式；非 TTY 时输出纯文本）')
    .option('--create',         '创建新配置')
    .option('--edit [name]',    '编辑配置，可指定名称')
    .option('--delete <name>',  '删除配置')
    .option('--default [name]', '设为默认配置，不带参数则交互选择')
    .option('-y, --yes',        '删除配置时不再确认')
    .action((action, name, opts) => configCommand({ ...opts, action, name }));

  program
    .command('list')
    .description('以纯文本列出所有配置（便于脚本使用）')
    .option('--json', '输出 JSON')
    .action(opts => {
      if (opts.json) {
        console.log(JSON.stringify(listCommandAsJson(), null, 2));
      } else {
        printConfigList();
      }
    });

  program
    .command('env')
    .description('打印默认配置的 settings 文件路径（便于静态引用）')
    .action(() => {
      const def = getDefault();
      if (!def) {
        console.error(chalk.red('\n  尚未设置默认配置'));
        console.error(chalk.gray('  使用 claudem config --default <name> 设置\n'));
        process.exit(1);
      }
      console.log(getConfigPath(def));
    });

  program
    .command('cache')
    .description('管理 claudem 的缓存')
    .option('--clear', '清除原生命令缓存')
    .action(opts => {
      if (opts.clear) {
        clearNativeCache();
        console.log(chalk.green('\n  ✓ 缓存已清除\n'));
      } else {
        console.log(chalk.gray('\n  可用: claudem cache --clear\n'));
      }
    });

  program.action(() => {
    const def = getDefault();
    if (def) {
      launchConfig(def, []).catch(e => {
        console.error(chalk.red(e.message));
        process.exit(1);
      });
    } else {
      program.help();
    }
  });

  program.addHelpText('after', `
示例:
  $ claudem                     启动默认配置（如未设默认则显示帮助）
  $ claudem config --list       查看并操作所有配置
  $ claudem config --create     创建新配置
  $ claudem config --edit cc1   编辑指定配置
  $ claudem config --default cc1 将 cc1 设为默认
  $ claudem cc1                 用 cc1 配置启动 Claude
  $ claudem cc1 --continue      继续上次会话（透传给 claude）
  $ claudem cc1 -p "帮我看这个"  带初始 prompt 启动
  $ claudem -p "帮我看这个"      用默认配置启动并带上参数
  $ claudem update              直接执行 claude 原生命令
  $ claudem -- mcp list         任意参数强制透传给 claude
  $ claudem list --json         以 JSON 列出配置
  $ claudem run list            配置名与子命令重名时，用它启动该配置
`);

  // 让 commander 不再自己 process.exit，统一由下面的 catch 决定退出码
  program.exitOverride();
  try {
    await program.parseAsync(argv);
  } catch (e) {
    if (typeof e.exitCode === 'number' && e.exitCode === 0) return; // --help / --version
    if (typeof e.code === 'string' && e.code.startsWith('commander.')) {
      process.exit(e.exitCode ?? 1); // commander 已经打印过错误信息
    }
    throw e;
  }
}

run().catch(e => {
  if (e.name === 'ExitPromptError' || e.message?.includes('SIGINT')) {
    console.log(chalk.gray('\n\n  已退出\n'));
    process.exit(0);
  }
  console.error(chalk.red(e.message));
  process.exit(1);
});
