import { select, input, checkbox, confirm } from '@inquirer/prompts';
import chalk from 'chalk';
import { setByPath, getByPath, parseValue } from './utils.js';
import { saveConfig } from './store.js';

const LEAF      = 'leaf';
const OBJECT    = 'object';
const ARRAY     = 'array';
const PAGE_SIZE = 15;

export async function editTree(configName, current) {
  let data = { ...current };
  const path = [];
  let page = 0;

  while (true) {
    const node = resolveNode(data, path);
    const action = await treePrompt(node, path, page);

    if (action.type === 'quit') break;

    if (action.type === 'back') {
      if (path.length === 0) break;
      path.pop();
      page = 0;
      continue;
    }
    if (action.type === 'page') {
      page = action.page;
      continue;
    }
    if (action.type === 'enter') {
      path.push(action.key);
      page = 0;
      continue;
    }
    if (action.type === 'edit') {
      const updated = await editLeaf(data, path, node);
      if (updated !== undefined) { data = updated; saveConfig(configName, data); }
      continue;
    }
    if (action.type === 'new-field') {
      const updated = await addField(data, path);
      if (updated !== undefined) { data = updated; saveConfig(configName, data); }
      continue;
    }
    if (action.type === 'delete-field') {
      const updated = await deleteField(data, path);
      if (updated !== undefined) { data = updated; saveConfig(configName, data); path.pop(); page = 0; }
      continue;
    }
    if (action.type === 'array-add') {
      const updated = await arrayAdd(data, path);
      if (updated !== undefined) { data = updated; saveConfig(configName, data); }
      continue;
    }
    if (action.type === 'array-del') {
      const updated = await arrayDel(data, path);
      if (updated !== undefined) { data = updated; saveConfig(configName, data); }
      continue;
    }
    if (action.type === 'array-edit') {
      const updated = await arrayEdit(data, path);
      if (updated !== undefined) { data = updated; saveConfig(configName, data); }
      continue;
    }
  }
}

function resolveNode(data, path) {
  const value = path.length === 0 ? data : getByPath(data, path.join('.'));
  if (value === undefined || value === null) return { type: LEAF, value: undefined };
  if (Array.isArray(value)) return { type: ARRAY, value };
  if (typeof value === 'object') return { type: OBJECT, value };
  return { type: LEAF, value };
}

async function treePrompt(node, path, page) {
  const choices = [];
  const indent = '  ';
  const prefix = path.length === 0 ? '根节点' : path.join('.');

  if (node.type === OBJECT) {
    const entries = Object.entries(node.value);
    for (const [k, v] of entries) {
      const child = resolveNode(node.value, [k]);
      const label = child.type === LEAF
        ? `${indent}${chalk.cyan(k)} = ${trunc(JSON.stringify(v))}`
        : `${indent}${chalk.yellow(k)} → ${child.type === ARRAY ? `数组(${v.length})` : '对象'}`;
      choices.push({ name: label, value: { type: 'enter', key: k } });
    }
    if (entries.length === 0) {
      choices.push({ name: chalk.gray(indent + '（空对象）'), value: { type: 'noop' } });
    }
    choices.push({ name: chalk.green(indent + '➕ 新增字段'), value: { type: 'new-field' } });
    if (path.length > 0) {
      choices.push({ name: chalk.red(indent + '🗑️  删除此字段'), value: { type: 'delete-field' } });
    }
    choices.push({ name: chalk.gray(indent + '← 返回上层'), value: { type: 'back' } });

  } else if (node.type === ARRAY) {
    const totalPages = Math.max(1, Math.ceil(node.value.length / PAGE_SIZE));
    const { items } = paginate(node.value, page);

    const preview = items.length === 0
      ? '（空数组）'
      : items.map(v => trunc(JSON.stringify(v), 24)).join(', ')
        + (node.value.length > PAGE_SIZE ? ` … (${page + 1}/${totalPages}页)` : '');
    console.log(chalk.gray('  ' + preview));

    choices.push({ name: `${indent}✏️  编辑条目`, value: { type: 'array-edit' } });
    choices.push({ name: `${indent}➕ 新增条目`, value: { type: 'array-add' } });
    choices.push({ name: `${indent}🗑️  删除条目`, value: { type: 'array-del' } });
    if (totalPages > 1) {
      if (page > 0) choices.push({ name: `${indent}◀ 上一页`, value: { type: 'page', page: page - 1 } });
      if (page < totalPages - 1) choices.push({ name: `${indent}▶ 下一页`, value: { type: 'page', page: page + 1 } });
    }
    choices.push({ name: chalk.red(indent + '🗑️  删除此字段'), value: { type: 'delete-field' } });
    choices.push({ name: chalk.gray(indent + '← 返回上层'), value: { type: 'back' } });

  } else {
    choices.push({ name: `${indent}✏️  编辑值: ${chalk.cyan(trunc(JSON.stringify(node.value)))}`, value: { type: 'edit' } });
    if (path.length > 0) {
      choices.push({ name: chalk.red(indent + '🗑️  删除此字段'), value: { type: 'delete-field' } });
    }
    choices.push({ name: chalk.gray(indent + '← 返回上层'), value: { type: 'back' } });
  }

  choices.push({ name: chalk.gray(indent + '✗ 结束编辑'), value: { type: 'quit' } });

  const msg = `${prefix}（${node.type === ARRAY ? '数组' : node.type === LEAF ? '值' : '对象'}）`;

  const picked = await select({ message: msg, choices, pageSize: 20 });
  if (picked.type === 'noop') return treePrompt(node, path, page);
  return picked;
}

// ─── 字段操作 ───────────────────────────────────────────────────────────────

async function addField(data, path) {
  const key = (await input({
    message: '新字段名:',
    validate: v => {
      if (!v.trim()) return '不能为空';
      if (v.includes('.')) return '字段名不能包含 "."（这里只添加当前层级的字段）';
      return true;
    },
  })).trim();

  const node = resolveNode(data, path);
  if (node.type === OBJECT && Object.prototype.hasOwnProperty.call(node.value, key)) {
    const ok = await confirm({ message: `字段 "${key}" 已存在，覆盖？`, default: false });
    if (!ok) return undefined;
  }

  const valueStr = await input({ message: '值（JSON 或字符串，空回车取消）:' });
  if (!valueStr.trim()) return undefined;

  return setByPath(data, [...path, key].join('.'), parseValue(valueStr));
}

async function deleteField(data, path) {
  if (path.length === 0) return undefined;
  const ok = await confirm({ message: `确认删除字段 "${path.join('.')}"？`, default: false });
  if (!ok) return undefined;

  const parentPath = path.slice(0, -1);
  const key = path[path.length - 1];
  const parent = parentPath.length === 0 ? { ...data } : { ...getByPath(data, parentPath.join('.')) };
  delete parent[key];

  if (parentPath.length === 0) return parent;
  return setByPath(data, parentPath.join('.'), parent);
}

// ─── 数组操作 ───────────────────────────────────────────────────────────────

async function selectWithPager({ message, choices }) {
  const totalPages = Math.max(1, Math.ceil(choices.length / PAGE_SIZE));
  let page = 0;

  const render = p => {
    const start = p * PAGE_SIZE;
    return [
      ...choices.slice(start, start + PAGE_SIZE).map((c, i) => ({
        ...c,
        name: `${c.name}  ${chalk.gray(`[${start + i + 1}]`)}`,
      })),
      ...(totalPages > 1 ? [
        { name: chalk.gray(`◀ 上一页  (${p + 1}/${totalPages})`), value: '__prev__' },
        { name: chalk.gray('▶ 下一页'), value: '__next__' },
      ] : []),
    ];
  };

  while (true) {
    const picked = await select({ message, choices: render(page), pageSize: PAGE_SIZE + 2 });
    if (picked === '__prev__') { page = Math.max(0, page - 1); continue; }
    if (picked === '__next__') { page = Math.min(totalPages - 1, page + 1); continue; }
    return picked;
  }
}

async function arrayDel(data, path) {
  const arr = [...(getByPath(data, path.join('.')) || [])];
  if (arr.length === 0) { console.log(chalk.yellow('  数组为空')); return undefined; }

  const indexes = await checkbox({
    message: '选择要删除的条目（空格勾选，回车确认）',
    choices: arr.map((v, i) => ({ name: trunc(JSON.stringify(v)), value: i })),
    pageSize: PAGE_SIZE,
  });

  if (indexes.length === 0) { console.log(chalk.gray('  未选择任何条目')); return undefined; }

  const keep = arr.filter((_, i) => !indexes.includes(i));
  console.log(chalk.green(`  ✓ 已删除 ${indexes.length} 条，当前 ${keep.length} 条`));
  return path.length === 0 ? keep : setByPath(data, path.join('.'), keep);
}

async function arrayEdit(data, path) {
  const arr = [...(getByPath(data, path.join('.')) || [])];
  if (arr.length === 0) { console.log(chalk.yellow('  数组为空')); return undefined; }

  const idx = await selectWithPager({
    message: '选择要编辑的条目',
    choices: arr.map((v, i) => ({ name: trunc(JSON.stringify(v)), value: i })),
  });

  console.log(chalk.gray(`\n  当前: ${JSON.stringify(arr[idx])}`));
  const newValStr = await input({ message: '输入新值（JSON 或字符串，空回车取消）:' });
  if (!newValStr.trim()) { console.log(chalk.gray('  已取消')); return undefined; }

  arr[idx] = parseValue(newValStr);
  console.log(chalk.green(`  ✓ → ${JSON.stringify(arr[idx])}`));
  return setByPath(data, path.join('.'), arr);
}

async function arrayAdd(data, path) {
  const arr = [...(getByPath(data, path.join('.')) || [])];
  const str = await input({ message: '新增条目（JSON 或字符串，空回车取消）:' });
  if (!str.trim()) { console.log(chalk.gray('  已取消')); return undefined; }

  arr.push(parseValue(str));
  console.log(chalk.green(`  ✓ 已添加，当前 ${arr.length} 条`));
  return path.length === 0 ? arr : setByPath(data, path.join('.'), arr);
}

// ─── 通用 ───────────────────────────────────────────────────────────────────

async function editLeaf(data, path, node) {
  console.log(chalk.gray(`\n  当前值: ${JSON.stringify(node.value)}`));
  const newValStr = await input({ message: '输入新值（JSON 或字符串，空回车取消）:' });
  if (!newValStr.trim()) { console.log(chalk.gray('  已取消')); return undefined; }
  const newVal = parseValue(newValStr);
  console.log(chalk.green(`  ✓ → ${JSON.stringify(newVal)}`));
  return setByPath(data, path.join('.'), newVal);
}

function paginate(arr, page) {
  const totalPages = Math.max(1, Math.ceil(arr.length / PAGE_SIZE));
  const p = Math.max(0, Math.min(page, totalPages - 1));
  const start = p * PAGE_SIZE;
  return { items: arr.slice(start, start + PAGE_SIZE), page: p, totalPages, start };
}

function trunc(v, max = 60) {
  if (v === undefined) return '(不存在)';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  if (s === undefined) return '(空)';
  return s.length > max ? s.slice(0, max) + '…' : s;
}
