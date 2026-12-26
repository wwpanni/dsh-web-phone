'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { loginBridgeScript, loginConfigScript, loginStateJson } = require('../src/login-bridge');

test('loginStateJson returns null without a password and escapes script elements', () => {
  assert.equal(loginStateJson(null), 'null');
  assert.equal(loginStateJson({}), 'null');
  const json = loginStateJson({ password: 'pw</script><b>', username: 'alice' });
  assert.equal(json.includes('</script>'), false);
  assert.match(json, /\\u003c\/script>/);
  assert.equal(JSON.parse(json).auto, true);
  assert.equal(JSON.parse(json).password, 'pw</script><b>');
});

test('loginBridgeScript and loginConfigScript are syntactically valid JavaScript', () => {
  assert.doesNotThrow(() => new Function(loginBridgeScript(null)));
  assert.doesNotThrow(() => new Function(loginBridgeScript({ password: 'secret', username: 'alice' })));
  assert.doesNotThrow(() => new Function(loginConfigScript({ password: 'secret', username: 'alice' })));
  assert.match(loginConfigScript(null), /__dshLoginConfig\(null\)/);
  assert.match(loginBridgeScript({ password: 'secret' }), /__dshLoginBridgeInstalled/);
});
