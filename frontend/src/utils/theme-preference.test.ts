import assert from 'node:assert/strict';
import test from 'node:test';

import { parseThemePreference, resolveColorScheme } from './theme-preference.ts';

test('parseThemePreference aceita só valores conhecidos', () => {
  assert.equal(parseThemePreference('dark'), 'dark');
  assert.equal(parseThemePreference('light'), 'light');
  assert.equal(parseThemePreference('blue'), 'system');
  assert.equal(parseThemePreference(null), 'system');
});

test('resolveColorScheme segue o sistema só quando a preferência é automática', () => {
  assert.equal(resolveColorScheme('system', 'dark'), 'dark');
  assert.equal(resolveColorScheme('system', null), 'light');
  assert.equal(resolveColorScheme('light', 'dark'), 'light');
  assert.equal(resolveColorScheme('dark', 'light'), 'dark');
});
