// 引导式创建里用到的候选项。
// 内置列表只作为"快捷选项"，随时可能落后于上游；可用环境变量覆盖，
// 或者在选择界面里直接选"手动输入"。

export const DEFAULT_MODELS = [
  'claude-opus-5-5',
  'claude-sonnet-5-5',
  'claude-haiku-5-5',
  'claude-fable-5-1',
];

export const TOOLS = [
  'Bash', 'Read', 'Write', 'Edit', 'Glob', 'Grep',
  'WebFetch', 'WebSearch', 'Agent', 'Skill', 'Task',
  'NotebookEdit', 'TodoWrite', 'LSP',
];

export const THEMES = [
  { name: 'dark   - 深色', value: 'dark' },
  { name: 'light  - 浅色', value: 'light' },
  { name: 'system - 跟随系统', value: 'system' },
];

// CLAUDEM_MODELS="a,b,c" 覆盖模型候选项
export function getModels() {
  const custom = (process.env.CLAUDEM_MODELS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return custom.length > 0 ? custom : DEFAULT_MODELS;
}

// CLAUDEM_TOOLS="Bash,Read" 覆盖工具候选项
export function getTools() {
  const custom = (process.env.CLAUDEM_TOOLS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return custom.length > 0 ? custom : TOOLS;
}
