import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRM_CRITICAL_ITEMS,
  DEFAULT_CRITICAL_ITEMS,
  detectBrmCriticalTokens,
} from './criticalRules';

test('detectBrmCriticalTokens detects all 31 configured critical transactions and objects', () => {
  assert.equal(DEFAULT_CRITICAL_ITEMS.length, 31);
  assert.ok(DEFAULT_CRITICAL_ITEMS.includes('LSMW'));
  assert.ok(DEFAULT_CRITICAL_ITEMS.includes('Z_USERSTAT'));
  assert.equal(BRM_CRITICAL_ITEMS.length, 31);
  const input = BRM_CRITICAL_ITEMS.map((item) => item.toLowerCase()).join(', ');
  const detected = detectBrmCriticalTokens(input);
  assert.deepEqual(detected, BRM_CRITICAL_ITEMS);
});

test('detectBrmCriticalTokens handles SAP authorization blocks, namespaces, delimiters, and deduplication', () => {
  const input = `
    S_DEVELOP (ACTVT: 03)
    /irm/gppm; SE16/SE16N
    M_EINK_FRG: 01
    Z_USERSTAT
    lsmw
    se16n
  `;
  assert.deepEqual(detectBrmCriticalTokens(input), [
    'S_DEVELOP',
    '/IRM/GPPM',
    'SE16',
    'SE16N',
    'M_EINK_FRG',
    'Z_USERSTAT',
    'LSMW',
  ]);
});

test('detectBrmCriticalTokens does not trigger false positives on partial substrings', () => {
  assert.deepEqual(
    detectBrmCriticalTokens('ME280 ZSE16N S_DEVELOP_X Z_OBJ_EXEMPLO SU01'),
    []
  );
  assert.deepEqual(detectBrmCriticalTokens('   '), []);
});
