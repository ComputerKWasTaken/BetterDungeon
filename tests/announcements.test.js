'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'services', 'announcements.js'), 'utf8');

function loadModule(overrides = {}) {
  const store = {};
  const calls = { fetch: 0 };
  const fakeChrome = {
    runtime: {
      getManifest: () => ({ version: '2.1.3' }),
    },
    storage: {
      local: {
        get(key, callback) {
          const result = {};
          if (Object.prototype.hasOwnProperty.call(store, key)) result[key] = store[key];
          if (callback) callback(result);
          return Promise.resolve(result);
        },
        set(items, callback) {
          Object.assign(store, items);
          if (callback) callback();
          return Promise.resolve();
        },
      },
    },
  };
  const context = {
    console,
    Promise,
    Error,
    Set,
    Date,
    JSON,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Math,
    fetch: async () => {
      calls.fetch += 1;
      throw new Error('fetch not stubbed');
    },
    chrome: fakeChrome,
    ...overrides,
  };
  context.globalThis = context;
  vm.runInNewContext(source, context, { filename: 'services/announcements.js' });
  return { module: context.BetterDungeonAnnouncements, context, store, calls };
}

function feedResponse(body, overrides = {}) {
  return {
    ok: true,
    status: 200,
    headers: { get: (name) => (name.toLowerCase() === 'etag' ? '"etag-1"' : null) },
    json: async () => body,
    ...overrides,
  };
}

const NOW = Date.parse('2026-12-04T12:00:00Z');
const baseContext = { now: NOW, channel: 'extension', version: '2.1.3', dismissedIds: [] };

test('normalization drops invalid entries and clamps fields', () => {
  const { module } = loadModule();
  const messages = module.normalizeFeed({
    messages: [
      null,
      'text',
      { text: 'missing id' },
      { id: 'missing-text' },
      { id: '  ', text: 'blank id' },
      { id: 'ok', text: '  Hello there.  ' },
    ],
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 'ok');
  assert.equal(messages[0].text, 'Hello there.');
  assert.equal(messages[0].type, 'info');
  assert.equal(messages[0].dismissible, true);

  const long = module.normalizeMessage({ id: 'long', text: 'x'.repeat(600) });
  assert.equal(long.text.length, 500);

  const warning = module.normalizeMessage({ id: 'w', text: 'Careful.', type: 'warning', dismissible: false });
  assert.equal(warning.type, 'warning');
  assert.equal(warning.dismissible, false);
  assert.equal(module.normalizeMessage({ id: 'x', text: 'Hi', type: 'urgent' }).type, 'info');
});

test('normalization filters urls, labels, platforms, and dates', () => {
  const { module } = loadModule();

  const http = module.normalizeMessage({ id: 'a', text: 'Hi', url: 'http://example.com' });
  assert.equal(http.url, undefined);
  assert.equal(http.urlLabel, undefined);

  const linked = module.normalizeMessage({ id: 'b', text: 'Hi', url: 'https://example.com/post' });
  assert.equal(linked.url, 'https://example.com/post');
  assert.equal(linked.urlLabel, 'Learn more');

  const labeled = module.normalizeMessage({
    id: 'c', text: 'Hi', url: 'https://example.com', urlLabel: 'y'.repeat(80),
  });
  assert.equal(labeled.urlLabel.length, 60);

  const platforms = module.normalizeMessage({
    id: 'd', text: 'Hi', platforms: ['android', 'carrier-pigeon'],
  });
  assert.deepEqual([...platforms.platforms], ['android']);
  const noPlatforms = module.normalizeMessage({ id: 'e', text: 'Hi', platforms: ['ios'] });
  assert.equal(noPlatforms.platforms, undefined);

  const dated = module.normalizeMessage({
    id: 'f', text: 'Hi', startsAt: '2026-12-04T00:00:00Z', expiresAt: 'not a date',
  });
  assert.equal(dated.startsAt, Date.parse('2026-12-04T00:00:00Z'));
  assert.equal(dated.expiresAt, undefined);
});

test('selection honors the time window', () => {
  const { module } = loadModule();
  const live = { id: 'live', text: 'Live', startsAt: NOW - 1000, expiresAt: NOW + 1000 };
  assert.equal(module.selectActiveMessage([live], baseContext).id, 'live');

  const future = { id: 'future', text: 'Later', startsAt: NOW + 1000 };
  assert.equal(module.selectActiveMessage([future], baseContext), null);

  const expired = { id: 'expired', text: 'Old', startsAt: NOW - 2000, expiresAt: NOW };
  assert.equal(module.selectActiveMessage([expired], baseContext), null);
});

test('selection honors platform and version windows', () => {
  const { module } = loadModule();
  const androidOnly = { id: 'android', text: 'App only', platforms: ['android'] };
  assert.equal(module.selectActiveMessage([androidOnly], baseContext), null);
  assert.equal(
    module.selectActiveMessage([androidOnly], { ...baseContext, channel: 'android' }).id,
    'android'
  );

  const futureMin = { id: 'min', text: 'Newer only', minVersion: '2.2.0' };
  assert.equal(module.selectActiveMessage([futureMin], baseContext), null);
  const atMin = { id: 'min-ok', text: 'New enough', minVersion: '2.1.3' };
  assert.equal(module.selectActiveMessage([atMin], baseContext).id, 'min-ok');

  const fixedMax = { id: 'max', text: 'Broken builds', maxVersion: '2.1.2' };
  assert.equal(module.selectActiveMessage([fixedMax], baseContext), null);
  const atMax = { id: 'max-ok', text: 'Still affected', maxVersion: '2.1.3' };
  assert.equal(module.selectActiveMessage([atMax], baseContext).id, 'max-ok');
});

test('selection skips dismissed messages and newest wins with a positional tie-break', () => {
  const { module } = loadModule();
  const older = { id: 'older', text: 'Older', startsAt: NOW - 5000 };
  const newer = { id: 'newer', text: 'Newer', startsAt: NOW - 1000 };
  assert.equal(module.selectActiveMessage([older, newer], baseContext).id, 'newer');
  assert.equal(
    module.selectActiveMessage([older, newer], { ...baseContext, dismissedIds: ['newer'] }).id,
    'older'
  );

  const first = { id: 'first', text: 'First', startsAt: NOW - 1000 };
  const second = { id: 'second', text: 'Second', startsAt: NOW - 1000 };
  assert.equal(module.selectActiveMessage([first, second], baseContext).id, 'second');

  const timeless = { id: 'timeless', text: 'No start' };
  assert.equal(module.selectActiveMessage([timeless, older], baseContext).id, 'older');
  assert.equal(module.selectActiveMessage([timeless], baseContext).id, 'timeless');
});

test('compareVersions defers to the update check when it is loaded', () => {
  const { module } = loadModule({
    BetterDungeonUpdateCheck: { compareVersions: () => 42 },
  });
  const gated = { id: 'gated', text: 'Gated', minVersion: '99.0.0' };
  assert.equal(module.selectActiveMessage([gated], baseContext).id, 'gated');
  assert.ok(module.compareVersions('1.0.0', '2.0.0') > 0);
});

test('malformed feeds normalize to empty and never clear the cache', async () => {
  let feed = { messages: [{ id: 'good', text: 'Still here.' }] };
  let malformed = false;
  const { module } = loadModule({
    fetch: async () => malformed
      ? feedResponse(null, { json: async () => { throw new Error('not json'); } })
      : feedResponse(feed),
  });

  // Length checks: arrays built inside the vm realm fail deepStrictEqual.
  assert.equal(module.normalizeFeed(null).length, 0);
  assert.equal(module.normalizeFeed('announcements').length, 0);
  assert.equal(module.normalizeFeed({}).length, 0);
  assert.equal(module.normalizeFeed({ messages: 'nope' }).length, 0);

  const first = await module.checkNow();
  assert.equal(first.id, 'good');

  malformed = true;
  const second = await module.checkNow();
  assert.equal(second.id, 'good', 'a malformed response keeps the last good messages');

  feed = { unexpected: true };
  malformed = false;
  const third = await module.checkNow();
  assert.equal(third.id, 'good', 'a feed without a messages array keeps the last good messages');
});

test('checkIfDue serves the cache inside the retry window and dismiss persists', async () => {
  const { module, calls } = loadModule({
    fetch: async () => {
      calls.fetch += 1;
      return feedResponse({ messages: [{ id: 'cached', text: 'From the feed.' }] });
    },
  });

  const first = await module.checkIfDue();
  assert.equal(first.id, 'cached');
  const fetchesAfterCheck = calls.fetch;
  assert.ok(fetchesAfterCheck > 0);

  const second = await module.checkIfDue();
  assert.equal(second.id, 'cached');
  assert.equal(calls.fetch, fetchesAfterCheck, 'no refetch before the next due time');

  const afterDismiss = await module.dismiss('cached');
  assert.equal(afterDismiss, null);
  assert.equal(await module.getActiveMessage(), null);
});
