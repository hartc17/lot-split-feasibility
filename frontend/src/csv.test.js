import assert from 'node:assert/strict';
import test from 'node:test';
import { toCsv } from './csv.js';

test('quotes commas, quotes and line breaks', () => {
  assert.equal(toCsv([['12 Main St, Unit 2', 'the "big" lot', 'a\nb']]), '"12 Main St, Unit 2","the ""big"" lot","a\nb"');
});

test('text cannot run as a formula, and negative numbers stay numbers', () => {
  assert.equal(toCsv([['=1+1', '-5', -78.6, null, 0]]), "'=1+1,'-5,-78.6,,0");
});
