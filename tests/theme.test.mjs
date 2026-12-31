import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseThemeChoice, resolveTheme, THEME_INIT_SCRIPT } from '../src/lib/theme.ts';

test('light is the default, whatever the device says', () => {
  assert.equal(parseThemeChoice(undefined), 'light');
  assert.equal(parseThemeChoice(null), 'light');
  assert.equal(parseThemeChoice('bogus'), 'light');
});

test('explicit choice wins over the device', () => {
  assert.equal(parseThemeChoice('dark'), 'dark');
  assert.equal(parseThemeChoice('system'), 'system');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('init script reads the stored choice before paint, light by default', () => {
  assert.match(THEME_INIT_SCRIPT, /zaiq-theme/);
  assert.match(THEME_INIT_SCRIPT, /c==='dark'/);
  assert.match(THEME_INIT_SCRIPT, /c==='system'/);
  assert.doesNotMatch(THEME_INIT_SCRIPT, /c!=='light'/);
});
