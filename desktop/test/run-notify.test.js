'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { RUN_NOTIFY_SCRIPT, parseRunNotifyMessage } = require('../src/run-notify');

function harness({ visible = true, focused = true, fetchResponse = null } = {}) {
  const posts = [];
  const timers = new Map();
  let nextId = 1;

  const document = {
    visibilityState: visible ? 'visible' : 'hidden',
    hasFocus: () => focused,
  };

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.listeners = [];
    }
    addEventListener(type, fn) {
      this.listeners.push({ type, fn });
    }
    emit(data) {
      for (const listener of this.listeners) {
        if (listener.type === 'message') listener.fn({ data });
      }
    }
  }
  FakeWebSocket.CONNECTING = 0;
  FakeWebSocket.OPEN = 1;
  FakeWebSocket.CLOSING = 2;
  FakeWebSocket.CLOSED = 3;

  const window = {
    WebSocket: FakeWebSocket,
    ReactNativeWebView: { postMessage: (text) => posts.push(JSON.parse(text)) },
  };
  if (fetchResponse !== null) {
    window.fetch = () => Promise.resolve({
      clone: () => ({ json: () => Promise.resolve(fetchResponse) }),
    });
  }

  const run = new Function('window', 'document', 'setTimeout', 'clearTimeout', RUN_NOTIFY_SCRIPT);
  run(
    window,
    document,
    (fn) => {
      const id = nextId++;
      timers.set(id, fn);
      return id;
    },
    (id) => timers.delete(id),
  );

  const socket = new window.WebSocket('ws://dsh.example.com/api/remote.mux');
  const send = (value) => {
    socket.emit(JSON.stringify({ type: 'item', streamId: 'reading', value }));
  };
  const baseline = (items) => send({ type: 'baseline', items });
  const changed = (state) => send({ type: 'changed', state });
  const flush = () => {
    for (const [id, fn] of [...timers.entries()]) {
      if (!timers.has(id)) continue;
      timers.delete(id);
      fn();
    }
  };

  return { window, posts, timers, baseline, changed, flush, send };
}

const state = (overrides = {}) => ({
  sessionId: 'session-1',
  completedTurn: 1,
  failed: false,
  readTurn: 1,
  manualUnread: false,
  ...overrides,
});

test('the injected detector is valid JavaScript', () => {
  assert.doesNotThrow(() => new Function(RUN_NOTIFY_SCRIPT));
  assert.equal(typeof RUN_NOTIFY_SCRIPT, 'string');
});

test('baseline never notifies and a new unread completion notifies when the page is hidden', () => {
  const h = harness({ visible: false, focused: false });
  h.baseline([state({ completedTurn: 3, readTurn: 3 })]);
  assert.equal(h.posts.length, 0);

  h.changed(state({ completedTurn: 4, readTurn: 3 }));
  assert.deepEqual(h.posts, [
    { type: 'DSH_RUN_COMPLETE', sessionId: 'session-1', turn: 4, failed: false },
  ]);
});

test('a visible focused page suppresses the notification once DSH acknowledges the turn', () => {
  const h = harness({ visible: true, focused: true });
  h.baseline([state({ completedTurn: 1, readTurn: 1 })]);
  h.changed(state({ completedTurn: 2, readTurn: 1 }));
  assert.equal(h.posts.length, 0);
  assert.equal(h.timers.size, 1);

  h.changed(state({ completedTurn: 2, readTurn: 2 }));
  h.flush();
  assert.equal(h.posts.length, 0);
});

test('a visible page still notifies for another unread session after the grace period', () => {
  const h = harness({ visible: true, focused: true });
  h.baseline([state({ sessionId: 'other', completedTurn: 1, readTurn: 1 })]);
  h.changed(state({ sessionId: 'other', completedTurn: 2, readTurn: 1 }));
  assert.equal(h.posts.length, 0);

  h.flush();
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].turn, 2);
});

test('failure is propagated and the same completed turn never notifies twice', () => {
  const h = harness({ visible: false, focused: false });
  h.baseline([state({ completedTurn: 1, readTurn: 1 })]);
  const failed = state({ completedTurn: 2, readTurn: 1, failed: true });
  h.changed(failed);
  h.changed(failed);
  assert.deepEqual(h.posts, [
    { type: 'DSH_RUN_COMPLETE', sessionId: 'session-1', turn: 2, failed: true },
  ]);
});

test('a reconnect baseline does not replay old completions', () => {
  const h = harness({ visible: false, focused: false });
  h.baseline([state({ completedTurn: 1, readTurn: 1 })]);
  h.baseline([state({ completedTurn: 5, readTurn: 5 })]);
  assert.equal(h.posts.length, 0);

  h.changed(state({ completedTurn: 6, readTurn: 5 }));
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].turn, 6);
});

test('parseRunNotifyMessage validates page messages', () => {
  assert.deepEqual(parseRunNotifyMessage('{"type":"DSH_RUN_COMPLETE","sessionId":"s","turn":3,"failed":true}'), {
    sessionId: 's',
    failed: true,
    turn: 3,
  });
  assert.deepEqual(parseRunNotifyMessage('{"type":"DSH_RUN_COMPLETE","sessionId":"s"}'), {
    sessionId: 's',
    failed: false,
    turn: 0,
  });
  assert.equal(parseRunNotifyMessage('not json'), null);
  assert.equal(parseRunNotifyMessage('{"type":"OTHER","sessionId":"s"}'), null);
  assert.equal(parseRunNotifyMessage('{"type":"DSH_RUN_COMPLETE"}'), null);
  assert.equal(parseRunNotifyMessage('{"type":"DSH_RUN_COMPLETE","sessionId":""}'), null);
  assert.equal(parseRunNotifyMessage('x'.repeat(2049)), null);
  assert.equal(parseRunNotifyMessage(null), null);
});

test('subagent sessions discovered from session/list are not notified', async () => {
  const h = harness({
    visible: false,
    focused: false,
    fetchResponse: {
      ok: true,
      value: { items: [{ sessionId: 'child-1', origin: 'subagent' }, { sessionId: 'root-1' }] },
    },
  });
  await h.window.fetch('api/session/list', { method: 'POST', body: '{}' });
  await Promise.resolve();
  await Promise.resolve();

  h.baseline([state({ sessionId: 'child-1', completedTurn: 1, readTurn: 1 })]);
  h.changed(state({ sessionId: 'child-1', completedTurn: 2, readTurn: 1 }));
  assert.equal(h.posts.length, 0);

  h.baseline([state({ sessionId: 'root-1', completedTurn: 1, readTurn: 1 })]);
  h.changed(state({ sessionId: 'root-1', completedTurn: 2, readTurn: 1 }));
  assert.equal(h.posts.length, 1);
});

test('subagent catalog ids observed over the socket are not notified', () => {
  const h = harness({ visible: false, focused: false });
  h.send({ type: 'projection', sessionId: 'root-1', changes: [{ key: 'subagentCatalog', val: [{ id: 'child-2', mode: 'one-shot' }] }] });
  h.baseline([state({ sessionId: 'child-2', completedTurn: 1, readTurn: 1 })]);
  h.changed(state({ sessionId: 'child-2', completedTurn: 2, readTurn: 1 }));
  assert.equal(h.posts.length, 0);
});
