import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseThemeChoice, resolveTheme, THEME_INIT_SCRIPT } from '../src/lib/theme.ts';

test('system is the default and follows the device', () => {
  assert.equal(parseThemeChoice(undefined), 'system');
  assert.equal(parseThemeChoice('bogus'), 'system');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('explicit choice wins over the device', () => {
  assert.equal(parseThemeChoice('dark'), 'dark');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
});

test('init script reads the stored choice before paint', () => {
  assert.match(THEME_INIT_SCRIPT, /zaiq-theme/);
  assert.match(THEME_INIT_SCRIPT, /prefers-color-scheme: dark/);
});
