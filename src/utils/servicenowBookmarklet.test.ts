import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildServiceNowBookmarkletCode } from './servicenowBookmarklet';

test('buildServiceNowBookmarkletCode embeds inline SVG shield with zero external image requests', () => {
  const code = buildServiceNowBookmarkletCode('https://basis.example.com');
  assert.ok(code.startsWith('javascript:'));

  const source = decodeURIComponent(code.replace(/^javascript:/, ''));

  // Valid JS syntax check
  assert.doesNotThrow(() => {
    new vm.Script(source);
  });

  // No broken cross-origin image URL inside ServiceNow panel/pill
  assert.ok(!source.includes('basis-logo.png'));
  assert.ok(!source.includes('<img '));

  // Uses inline SVG shield cleanly in both fab and header without duplicate id attributes
  assert.ok(source.includes('<svg viewBox="0 0 24 24"'));
  assert.ok(!/\bid="/.test(source.match(/var SHIELD_SVG=[^;]+;/)?.[0] ?? ''));
  assert.ok(source.includes('<span class="logo">\'+SHIELD_SVG+\'</span>'));
  assert.ok(source.includes('<span class="logo-h">\'+SHIELD_SVG+\'</span>'));
  assert.ok(source.includes('grid-template-columns:1fr 1fr'));
  assert.ok(source.includes('<div class="m-opts">'));
});
