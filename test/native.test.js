import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNativeCommands } from '../src/native.js';

test('解析 Commands: 段落', () => {
  const help = `
Usage: claude [options] [command] [prompt]

Options:
  -v, --version    output the version number
  -h, --help       display help

Commands:
  mcp [command]     Configure the MCP servers
  doctor            Check the health of your installation
  update            Update Claude Code
  plugin <cmd>      Manage plugins
`;
  const set = parseNativeCommands(help);
  assert.deepEqual([...set].sort(), ['doctor', 'mcp', 'plugin', 'update']);
});

test('忽略 Options: 段落里的参数', () => {
  const help = `
Options:
  -p, --print    print mode
  --model <m>    pick model

Commands:
  agents    list agents
`;
  const set = parseNativeCommands(help);
  assert.equal(set.has('agents'), true);
  assert.equal(set.has('model'), false);
  assert.equal(set.has('print'), false);
});

test('空输入不抛错', () => {
  assert.equal(parseNativeCommands('').size, 0);
});

test('Commands 段落遇到下一个顶格小节即结束', () => {
  const help = `
Commands:
  mcp [command]   Configure MCP servers

Options:
  --model <m>     pick model
`;
  const set = parseNativeCommands(help);
  assert.deepEqual([...set], ['mcp']);
});

test('支持带连字符的子命令', () => {
  const set = parseNativeCommands(`
Commands:
  setup-token    Create a token
  auto-mode      Toggle auto mode
`);
  assert.deepEqual([...set].sort(), ['auto-mode', 'setup-token']);
});
