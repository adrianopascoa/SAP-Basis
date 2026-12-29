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

test('buildServiceNowBookmarkletCode enforces validated origin and noopener,noreferrer on window.open', () => {
  const validCode = buildServiceNowBookmarkletCode('https://basis.example.com/some/path?x=1');
  const validSource = decodeURIComponent(validCode.replace(/^javascript:/, ''));

  assert.ok(validSource.includes('var APP_ORIGIN="https://basis.example.com";'));
  assert.ok(!validSource.includes('p.origin'));
  assert.ok(!validSource.includes('state.origin+'));
  assert.ok(validSource.includes("window.open(url,'_blank','noopener,noreferrer')"));

  // Rejects unsafe schemes like javascript: and falls back to safe origin
  const unsafeCode = buildServiceNowBookmarkletCode('javascript:alert(1)');
  const unsafeSource = decodeURIComponent(unsafeCode.replace(/^javascript:/, ''));
  assert.ok(unsafeSource.includes('var APP_ORIGIN="http://localhost:3001";'));
  assert.ok(!unsafeSource.includes('alert(1)'));
});

