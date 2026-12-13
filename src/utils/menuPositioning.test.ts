import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDropdownViewportClamp, computeSubmenuSide } from './menuPositioning';

test('computeDropdownViewportClamp shifts dropdown left when right edge overflows viewport', () => {
  const res = computeDropdownViewportClamp({
    rect: { left: 1050, width: 260, height: 240 },
    parentRect: { top: 100, bottom: 132, left: 1050, right: 1180 },
    shiftXCurrent: 0,
    viewportWidth: 1200,
    viewportHeight: 800,
  });

  // 1050 + 260 = 1310 > 1200 - 8 (1192) => shiftX = -118
  assert.equal(res.shiftX, -118);
  assert.equal(res.openUp, false);
  assert.equal(res.maxHeight, undefined);
});

test('computeDropdownViewportClamp clamps to left margin on narrow viewport', () => {
  const res = computeDropdownViewportClamp({
    rect: { left: 20, width: 340, height: 220 },
    parentRect: { top: 90, bottom: 120, left: 20, right: 120 },
    shiftXCurrent: 0,
    viewportWidth: 360,
    viewportHeight: 740,
  });

  assert.equal(res.shiftX, -8);
});

test('computeDropdownViewportClamp flips upward when space below is tight and space above is larger', () => {
  const res = computeDropdownViewportClamp({
    rect: { left: 100, width: 240, height: 320 },
    parentRect: { top: 520, bottom: 552, left: 100, right: 200 },
    shiftXCurrent: 0,
    viewportWidth: 1280,
    viewportHeight: 700,
    naturalHeight: 320,
  });

  assert.equal(res.openUp, true);
  assert.equal(res.maxHeight, undefined);
});

test('computeDropdownViewportClamp constrains maxHeight when vertical space is tight', () => {
  const res = computeDropdownViewportClamp({
    rect: { left: 100, width: 240, height: 420 },
    parentRect: { top: 120, bottom: 152, left: 100, right: 200 },
    shiftXCurrent: 0,
    viewportWidth: 1280,
    viewportHeight: 400,
    naturalHeight: 420,
  });

  assert.equal(res.openUp, false);
  assert.equal(res.maxHeight, 236);
});

test('computeSubmenuSide flips cascading submenu to the left when right side overflows viewport', () => {
  assert.equal(computeSubmenuSide({ left: 950, right: 1180 }, 200, 1280), 'left');
  assert.equal(computeSubmenuSide({ left: 200, right: 440 }, 200, 1280), 'right');
});
