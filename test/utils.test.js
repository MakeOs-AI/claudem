import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getByPath, setByPath, parseValue, formatTime, isPlainObject } from '../src/utils.js';
import { maskSecret } from '../src/config-cmd.js';

test('getByPath 读取嵌套值', () => {
  assert.equal(getByPath({ a: { b: { c: 1 } } }, 'a.b.c'), 1);
  assert.equal(getByPath({ a: {} }, 'a.b.c'), undefined);
  assert.equal(getByPath({ a: null }, 'a.b'), undefined);
});

test('setByPath 不修改原对象', () => {
  const src = { a: { b: 1 } };
  const out = setByPath(src, 'a.b', 2);
  assert.equal(src.a.b, 1);
  assert.equal(out.a.b, 2);
});

test('setByPath 自动创建中间对象', () => {
  assert.deepEqual(setByPath({}, 'a.b.c', 'x'), { a: { b: { c: 'x' } } });
});

test('setByPath 拒绝空路径段', () => {
  assert.throws(() => setByPath({}, 'a..b', 1), /非法字段路径/);
});

test('setByPath 不会污染 Object.prototype', () => {
  setByPath({}, '__proto__.polluted', true);
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal({}.polluted, undefined);

  const out = setByPath({}, 'constructor.prototype.injected', true);
  assert.equal(Object.prototype.injected, undefined);
  assert.equal(Object.hasOwn(Object.prototype, 'injected'), false);
  assert.equal(typeof out, 'object');
});

test('parseValue JSON 优先，失败返回字符串', () => {
  assert.deepEqual(parseValue('[1,2]'), [1, 2]);
  assert.equal(parseValue('true'), true);
  assert.equal(parseValue('42'), 42);
  assert.equal(parseValue('hello'), 'hello');
  assert.equal(parseValue('"quoted"'), 'quoted');
});

test('isPlainObject', () => {
  assert.equal(isPlainObject({}), true);
  assert.equal(isPlainObject([]), false);
  assert.equal(isPlainObject(null), false);
  assert.equal(isPlainObject('x'), false);
});

test('formatTime 输出定长时间（表格可对齐）', () => {
  const s = formatTime(new Date(2026, 0, 2, 3, 4));
  assert.equal(s, '2026-01-02 03:04');
});

test('maskSecret 只保留首尾，短值全部打码', () => {
  assert.equal(maskSecret('sk-ant-api03-abcdefghijklmn-zxcv'), 'sk-a******zxcv');
  assert.equal(maskSecret('short'), '******');
  assert.equal(maskSecret(''), '******');
});
