import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSites, readChange, saveSites } from './siteStorage.js';

class FakeStorage {
  constructor(maxItems = Infinity) { this.items = new Map(); this.maxItems = maxItems; this.writes = 0; }
  get length() { return this.items.size; }
  key(i) { return [...this.items.keys()][i]; }
  getItem(key) { return this.items.get(key) ?? null; }
  removeItem(key) { this.items.delete(key); }
  setItem(key, value) {
    if (!this.items.has(key) && this.items.size >= this.maxItems) throw new Error('QuotaExceededError');
    this.items.set(key, value);
    this.writes += 1;
  }
}
const site = (id, createdAt = 1) => ({ id, createdAt, label: id, loading: false, splitSectionsLoading: false });

test('sites come back in the order they were added, with nothing left running', () => {
  const storage = new FakeStorage();
  saveSites(storage, new Map(), [site('b', 2), { ...site('a', 1), loading: true }]);
  assert.deepEqual(loadSites(storage), [site('a', 1), site('b', 2)]);
});

test('saving one change leaves sites added by another tab alone', () => {
  const storage = new FakeStorage();
  const saved = new Map();
  const a = site('a');
  saveSites(storage, saved, [a]);
  saveSites(storage, new Map(), [site('from-other-tab')]);
  storage.writes = 0;
  saveSites(storage, saved, [a, site('b')]);
  assert.equal(storage.writes, 1);
  assert.equal(loadSites(storage).length, 3);
});

test('removing a site deletes its record', () => {
  const storage = new FakeStorage();
  const saved = new Map();
  saveSites(storage, saved, [site('a'), site('b')]);
  saveSites(storage, saved, [site('b')]);
  assert.deepEqual(loadSites(storage).map((s) => s.id), ['b']);
});

test('says when storage is full, and saves once there is room', () => {
  const storage = new FakeStorage(1);
  const saved = new Map();
  const [a, b] = [site('a'), site('b')];
  assert.equal(saveSites(storage, saved, [a, b]), false);
  assert.equal(saveSites(storage, saved, [b]), true);
  assert.deepEqual(loadSites(storage).map((s) => s.id), ['b']);
});

test('records it cannot read are skipped but kept', () => {
  const storage = new FakeStorage();
  storage.setItem('site:bad', '{');
  storage.setItem('site:newer', JSON.stringify({ version: 99, site: site('newer') }));
  storage.setItem('unrelated', 'x');
  assert.deepEqual(loadSites(storage), []);
  assert.equal(storage.length, 3);
});

test('reads what another tab saved or removed', () => {
  const newValue = JSON.stringify({ version: 1, site: site('a') });
  assert.deepEqual(readChange({ key: 'site:a', newValue }), { id: 'a', site: site('a') });
  assert.deepEqual(readChange({ key: 'site:a', newValue: null }), { id: 'a', site: null });
  assert.equal(readChange({ key: 'theme', newValue: 'x' }), null);
});
