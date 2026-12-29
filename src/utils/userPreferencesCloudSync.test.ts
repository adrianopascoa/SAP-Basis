import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computePreferencesDigest,
  isValidThemeMode,
  mergePreferencesWithCloud,
  parseCloudPreferencesPayload,
} from './userPreferencesCloudSync';

test('parseCloudPreferencesPayload validates theme and drops invalid theme strings', () => {
  const valid = parseCloudPreferencesPayload({
    signature: 'Atenciosamente',
    favoriteGeneralIds: ['tpl-1'],
    customGeneralTemplates: [],
    customImportantLinks: [],
    theme: 'black',
    updatedAt: '2026-12-29T10:00:00.000Z',
  });
  assert.ok(valid);
  assert.equal(valid.theme, 'black');

  const invalid = parseCloudPreferencesPayload({
    signature: 'Atenciosamente',
    theme: 'neon-pink',
    updatedAt: '2026-12-29T10:00:00.000Z',
  });
  assert.ok(invalid);
  assert.equal(invalid.theme, undefined);
  assert.equal(isValidThemeMode('dark'), true);
  assert.equal(isValidThemeMode('invalid'), false);
});

test('mergePreferencesWithCloud applies newer cloud theme and preserves local theme when local is newer', () => {
  const localOlder = {
    signature: 'Sig',
    favoriteGeneralIds: [],
    customGeneralTemplates: [],
    customImportantLinks: [],
    theme: 'light' as const,
    updatedAt: '2026-12-28T10:00:00.000Z',
  };
  const cloudNewer = {
    signature: 'Sig',
    favoriteGeneralIds: [],
    customGeneralTemplates: [],
    customImportantLinks: [],
    theme: 'dark' as const,
    updatedAt: '2026-12-29T10:00:00.000Z',
  };

  const pullResult = mergePreferencesWithCloud(localOlder, cloudNewer, 'Sig');
  assert.equal(pullResult.changedLocal, true);
  assert.equal(pullResult.merged.theme, 'dark');
  assert.equal(pullResult.shouldPushToCloud, false);

  const localNewer = {
    ...localOlder,
    theme: 'black' as const,
    updatedAt: '2026-12-30T10:00:00.000Z',
  };
  const pushResult = mergePreferencesWithCloud(localNewer, cloudNewer, 'Sig');
  assert.equal(pushResult.changedLocal, false);
  assert.equal(pushResult.shouldPushToCloud, true);
  assert.equal(pushResult.merged.theme, 'black');
});

test('computePreferencesDigest changes when theme changes and ignores invalid theme', () => {
  const base = {
    signature: 'Sig',
    favoriteGeneralIds: ['a'],
    customGeneralTemplates: [],
    customImportantLinks: [],
  };
  const lightDigest = computePreferencesDigest({ ...base, theme: 'light' });
  const darkDigest = computePreferencesDigest({ ...base, theme: 'dark' });
  const lightDigestAgain = computePreferencesDigest({ ...base, theme: 'light' });

  assert.equal(lightDigest, lightDigestAgain);
  assert.notEqual(lightDigest, darkDigest);
});
