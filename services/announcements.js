// BetterDungeon - Developer Announcements
// Fetches short developer messages (known issues, incoming fixes, update
// news) from a JSON feed hosted in a dedicated GitHub Gist and
// surfaces the newest active one in the popup and in the game page.
// Announcements are content, not an update mechanism, so every install
// checks — including store-managed copies the update check skips.

(function () {
  'use strict';

  if (globalThis.BetterDungeonAnnouncements) return;

  var FEED_URL = 'https://gist.githubusercontent.com/ComputerKWasTaken/808d79b4b123b13e8af1e3e6c1d78da0/raw/announcements.json';
  var STORAGE_KEY = 'betterDungeonAnnouncements';
  var CHECK_INTERVAL_MS = 60 * 60 * 1000;
  var FAILURE_RETRY_MS = 15 * 60 * 1000;
  var REQUEST_TIMEOUT_MS = 10000;
  var MAX_TEXT_LENGTH = 500;
  var MAX_LABEL_LENGTH = 60;
  var CHANNELS = ['extension', 'android'];

  var inflightCheck = null;

  function runtimeApi() {
    if (typeof chrome !== 'undefined' && chrome?.runtime?.getManifest) return chrome;
    if (typeof browser !== 'undefined' && browser?.runtime?.getManifest) return browser;
    return null;
  }

  function storageArea() {
    var api = runtimeApi();
    return api?.storage?.local || null;
  }

  function getManifest() {
    try {
      return runtimeApi()?.runtime?.getManifest?.() || {};
    } catch (error) {
      return {};
    }
  }

  function currentVersion() {
    return String(getManifest().version || '0.0.0');
  }

  function getChannel() {
    return globalThis.BetterDungeonPlatform?.kind === 'android-webview'
      ? 'android'
      : 'extension';
  }

  function parseVersion(value) {
    var match = String(value || '').trim().match(/^v?(\d+(?:\.\d+)*)/i);
    if (!match) return null;
    return match[1].split('.').map(function (part) { return Number(part); });
  }

  // Mirrors services/update-check.js; the shared implementation wins when
  // that module is already loaded in this context.
  function compareVersions(a, b) {
    var shared = globalThis.BetterDungeonUpdateCheck?.compareVersions;
    if (typeof shared === 'function') return shared(a, b);
    var pa = parseVersion(a);
    var pb = parseVersion(b);
    if (!pa || !pb) return 0;
    var length = Math.max(pa.length, pb.length);
    for (var i = 0; i < length; i++) {
      var diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    var aPre = /-/i.test(String(a));
    var bPre = /-/i.test(String(b));
    if (aPre !== bPre) return aPre ? -1 : 1;
    return 0;
  }

  function storageRead() {
    var area = storageArea();
    if (!area) return Promise.resolve({});
    return new Promise(function (resolve) {
      var settled = false;
      var done = function (result) {
        if (settled) return;
        settled = true;
        var state = result && result[STORAGE_KEY];
        resolve(state && typeof state === 'object' ? state : {});
      };
      try {
        var maybePromise = area.get(STORAGE_KEY, done);
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(done, function () { done({}); });
        }
      } catch (error) {
        try {
          var fallback = area.get(STORAGE_KEY);
          if (fallback && typeof fallback.then === 'function') {
            fallback.then(done, function () { done({}); });
          } else {
            done({});
          }
        } catch (innerError) {
          done({});
        }
      }
    });
  }

  function storageWrite(state) {
    var area = storageArea();
    if (!area) return Promise.resolve();
    return new Promise(function (resolve) {
      var payload = {};
      payload[STORAGE_KEY] = state;
      var settled = false;
      var done = function () {
        if (settled) return;
        settled = true;
        resolve();
      };
      try {
        var maybePromise = area.set(payload, done);
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(done, done);
        }
      } catch (error) {
        try {
          var fallback = area.set(payload);
          if (fallback && typeof fallback.then === 'function') {
            fallback.then(done, done);
          } else {
            done();
          }
        } catch (innerError) {
          done();
        }
      }
    });
  }

  function parseTimestamp(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string' || !value) return null;
    var time = Date.parse(value);
    return Number.isFinite(time) ? time : null;
  }

  // Feed entries are untrusted input: anything malformed is dropped, and
  // surviving fields are clamped to the shapes renderers rely on.
  function normalizeMessage(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var id = typeof raw.id === 'string' ? raw.id.trim() : '';
    var text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!id || !text) return null;

    var message = {
      id: id,
      text: text.slice(0, MAX_TEXT_LENGTH),
      type: raw.type === 'warning' ? 'warning' : 'info',
      dismissible: raw.dismissible !== false
    };
    if (typeof raw.url === 'string' && raw.url.startsWith('https://')) {
      message.url = raw.url;
      var label = typeof raw.urlLabel === 'string' ? raw.urlLabel.trim() : '';
      message.urlLabel = (label || 'Learn more').slice(0, MAX_LABEL_LENGTH);
    }
    var startsAt = parseTimestamp(raw.startsAt);
    if (startsAt !== null) message.startsAt = startsAt;
    var expiresAt = parseTimestamp(raw.expiresAt);
    if (expiresAt !== null) message.expiresAt = expiresAt;
    if (Array.isArray(raw.platforms)) {
      var platforms = raw.platforms.filter(function (entry) {
        return CHANNELS.indexOf(entry) !== -1;
      });
      if (platforms.length) message.platforms = platforms;
    }
    if (parseVersion(raw.minVersion)) message.minVersion = String(raw.minVersion);
    if (parseVersion(raw.maxVersion)) message.maxVersion = String(raw.maxVersion);
    return message;
  }

  function normalizeFeed(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.messages)) return [];
    var messages = [];
    for (var i = 0; i < data.messages.length; i++) {
      var message = normalizeMessage(data.messages[i]);
      if (message) messages.push(message);
    }
    return messages;
  }

  // Pure selection over normalized messages. Newest startsAt wins (missing
  // counts as 0); on a tie the later feed entry wins.
  function selectActiveMessage(messages, context) {
    var options = context && typeof context === 'object' ? context : {};
    var now = typeof options.now === 'number' ? options.now : Date.now();
    var channel = typeof options.channel === 'string' ? options.channel : getChannel();
    var version = typeof options.version === 'string' ? options.version : currentVersion();
    var dismissed = Array.isArray(options.dismissedIds) ? options.dismissedIds : [];

    var winner = null;
    var winnerStart = 0;
    var list = Array.isArray(messages) ? messages : [];
    for (var i = 0; i < list.length; i++) {
      var message = list[i];
      if (!message || typeof message !== 'object' || !message.id) continue;
      if (dismissed.indexOf(message.id) !== -1) continue;
      var start = parseTimestamp(message.startsAt) || 0;
      if (start > now) continue;
      var expiry = parseTimestamp(message.expiresAt);
      if (expiry !== null && now >= expiry) continue;
      if (Array.isArray(message.platforms) && message.platforms.length &&
          message.platforms.indexOf(channel) === -1) continue;
      if (message.minVersion && compareVersions(version, message.minVersion) < 0) continue;
      if (message.maxVersion && compareVersions(version, message.maxVersion) > 0) continue;
      if (!winner || start >= winnerStart) {
        winner = message;
        winnerStart = start;
      }
    }
    return winner;
  }

  function readState() {
    return storageRead().then(function (state) {
      return {
        etag: typeof state.etag === 'string' ? state.etag : '',
        messages: Array.isArray(state.messages) ? state.messages : [],
        dismissedIds: Array.isArray(state.dismissedIds)
          ? state.dismissedIds.filter(function (id) { return typeof id === 'string'; })
          : [],
        lastCheckedAt: Number(state.lastCheckedAt || 0),
        nextRetryAt: Number(state.nextRetryAt || 0),
        lastError: typeof state.lastError === 'string' ? state.lastError : ''
      };
    });
  }

  function activeFromState(state) {
    return selectActiveMessage(state.messages, {
      now: Date.now(),
      channel: getChannel(),
      version: currentVersion(),
      dismissedIds: state.dismissedIds
    });
  }

  async function getActiveMessage() {
    return activeFromState(await readState());
  }

  async function fetchFeed(state) {
    var headers = { 'Accept': 'application/json' };
    if (state.etag) headers['If-None-Match'] = state.etag;

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = null;
    if (controller) {
      timer = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS);
    }

    try {
      var response = await fetch(FEED_URL, {
        method: 'GET',
        headers: headers,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: controller ? controller.signal : undefined
      });

      if (response.status === 304) return state;
      if (!response.ok) {
        throw { code: 'request_failed', message: 'Announcements feed returned HTTP ' + response.status };
      }

      var data = await response.json();
      if (!data || typeof data !== 'object' || !Array.isArray(data.messages)) {
        // A malformed feed must not wipe the last good messages.
        throw { code: 'malformed_feed', message: 'Announcements feed has no messages array' };
      }
      state.etag = response.headers.get('etag') || state.etag || '';
      state.messages = normalizeFeed(data);
      return state;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Runs one check unconditionally and resolves to the active message.
  // `reason` records what triggered it. Failures never reject.
  async function checkNow(reason) {
    if (inflightCheck) return inflightCheck;
    inflightCheck = (async function () {
      var state = await readState();
      try {
        state = await fetchFeed(state);
        state.lastCheckedAt = Date.now();
        state.nextRetryAt = Date.now() + CHECK_INTERVAL_MS;
        state.lastError = '';
      } catch (error) {
        state.nextRetryAt = Date.now() + FAILURE_RETRY_MS;
        state.lastError = String(error?.message || error || 'check failed');
      }
      await storageWrite(state);
      return activeFromState(state);
    })();
    try {
      return await inflightCheck;
    } finally {
      inflightCheck = null;
    }
  }

  // Automatic entry point: honors the retry schedule set by the last check.
  async function checkIfDue() {
    var state = await readState();
    var due = Number(state.nextRetryAt || 0);
    if (due && Date.now() < due) return activeFromState(state);
    return checkNow('scheduled');
  }

  async function dismiss(id) {
    var state = await readState();
    var key = String(id || '');
    if (key && state.dismissedIds.indexOf(key) === -1) {
      state.dismissedIds.push(key);
      await storageWrite(state);
    }
    return activeFromState(state);
  }

  globalThis.BetterDungeonAnnouncements = Object.freeze({
    FEED_URL: FEED_URL,
    compareVersions: compareVersions,
    getChannel: getChannel,
    normalizeMessage: normalizeMessage,
    normalizeFeed: normalizeFeed,
    selectActiveMessage: selectActiveMessage,
    getActiveMessage: getActiveMessage,
    checkNow: checkNow,
    checkIfDue: checkIfDue,
    dismiss: dismiss
  });
})();
