'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { NSIS_UPDATE_ARGS, portableTarget, portableUpdateScript } = require('../src/update-install');

test('NSIS silent update arguments match electron-builder update mode', () => {
  assert.deepEqual(NSIS_UPDATE_ARGS, ['--updated', '/S', '--force-run']);
});

test('portableTarget reads PORTABLE_EXECUTABLE_FILE', () => {
  assert.equal(portableTarget({}), null);
  assert.equal(portableTarget({ PORTABLE_EXECUTABLE_FILE: 'C:\\Apps\\DSH.exe' }), 'C:\\Apps\\DSH.exe');
  assert.equal(portableTarget({ PORTABLE_EXECUTABLE_FILE: '' }), null);
});

test('portable update script waits for exit, retries copy and relaunches via env paths', () => {
  const script = portableUpdateScript();
  assert.match(script, /tasklist \/FI "PID eq %DSH_UPDATE_PID%"/);
  assert.match(script, /copy \/y "%DSH_UPDATE_SRC%" "%DSH_UPDATE_DST%"/);
  assert.match(script, /start "" "%DSH_UPDATE_DST%"/);
  assert.match(script, /:copyretry/);
  assert.match(script, /if %tries% GEQ 120 goto fail/);
  assert.equal(/[^\x00-\x7F]/.test(script), false);
});
