import { select, input, checkbox, confirm } from '@inquirer/prompts';
import chalk from 'chalk';
import { getModels, getTools, THEMES } from './defaults.js';

export async function runGuidedCreate() {
  const config = {};
  console.log(chalk.cyan('\n  📝 引导式配置创建\n'));

  // 模型
  const models = getModels();
  const modelChoice = await select({
    message: '选择模型',
    choices: [
      ...models.map(m => ({ name: m, value: m })),
      { name: '手动输入', value: '__custom__' },
      { name: '不设置（沿用 Claude Code 默认）', value: '__none__' },
    ],
  });
  if (modelChoice === '__custom__') {
    const custom = (await input({ message: '输入模型名称:' })).trim();
    if (custom) config.model = custom;
  } else if (modelChoice !== '__none__') {
    config.model = modelChoice;
  }

  // 主题
  config.theme = await select({ message: '主题', choices: THEMES });

  // 允许 / 禁止的工具
  const tools = getTools();
  const allowTools = await checkbox({
    message: '允许的工具 permissions.allow（空选则不设置）',
    choices: tools.map(t => ({ name: t, value: t })),
    pageSize: 15,
  });

  const denyChoices = tools.filter(t => !allowTools.includes(t));
  const denyTools = denyChoices.length === 0 ? [] : await checkbox({
    message: '禁止的工具 permissions.deny（空选则不设置）',
    choices: denyChoices.map(t => ({ name: t, value: t })),
    pageSize: 15,
  });

  if (allowTools.length > 0 || denyTools.length > 0) {
    config.permissions = {};
    if (allowTools.length > 0) config.permissions.allow = allowTools;
    if (denyTools.length > 0) config.permissions.deny = denyTools;
  }

  // 环境变量
  const addEnv = await confirm({ message: '是否添加环境变量？', default: false });
  if (addEnv) {
    config.env = {};
    let more = true;
    while (more) {
      const key = (await input({ message: '  变量名:' })).trim();
      if (!key) break;
      const val = await input({ message: `  ${key} 的值:` });
      config.env[key] = val;
      more = await confirm({ message: '  继续添加？', default: false });
    }
    if (Object.keys(config.env).length === 0) delete config.env;
  }

  // includeCoAuthoredBy
  config.includeCoAuthoredBy = await confirm({
    message: '提交时是否包含 "Co-authored-by: Claude"？',
    default: false,
  });

  return config;
}
