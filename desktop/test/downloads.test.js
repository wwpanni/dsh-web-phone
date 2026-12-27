'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { Downloads, uniqueDownloadPath } = require('../src/downloads');

class FakeSession extends EventEmitter {}

class FakeDownloadItem extends EventEmitter {
  constructor(filename) {
    super();
    this.filename = filename;
    this.url = 'https://example.com/file.zip';
    this.total = 100;
    this.received = 0;
    this.state = 'progressing';
    this.savePath = '';
  }
  getFilename() {
    return this.filename;
  }
  getURL() {
    return this.url;
  }
  getTotalBytes() {
    return this.total;
  }
  getReceivedBytes() {
    return this.received;
  }
  getState() {
    return this.state;
  }
  getSavePath() {
    return this.savePath;
  }
  setSavePath(value) {
    this.savePath = value;
  }
}

test('downloads records progress, completion and persists history', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-downloads-test-'));
  const file = path.join(dir, 'downloads.json');
  const session = new FakeSession();
  const changes = [];
  const downloads = new Downloads({ session, file, onChange: (list) => changes.push(list) });

  const item = new FakeDownloadItem('archive.zip');
  session.emit('will-download', {}, item);
  assert.equal(downloads.list().length, 1);
  assert.equal(downloads.list()[0].state, 'progressing');

  item.received = 40;
  item.emit('updated', {}, 'progressing');
  assert.equal(downloads.list()[0].receivedBytes, 40);

  item.received = 100;
  item.state = 'completed';
  item.savePath = path.join(dir, 'archive.zip');
  item.emit('done', {}, 'completed');
  assert.equal(downloads.list()[0].state, 'completed');
  assert.equal(downloads.list()[0].path, item.savePath);
  assert.ok(changes.length >= 1);

  const reloaded = new Downloads({ session: new FakeSession(), file });
  assert.equal(reloaded.list().length, 1);
  assert.equal(reloaded.list()[0].filename, 'archive.zip');
  assert.equal(reloaded.list()[0].state, 'completed');

  assert.equal(reloaded.remove(reloaded.list()[0].id), true);
  assert.equal(reloaded.list().length, 0);
  downloads.dispose();
});

test('downloads calls onCompleted only after a successful transfer', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-downloads-test-'));
  const file = path.join(dir, 'downloads.json');
  const session = new FakeSession();
  const completed = [];
  const downloads = new Downloads({
    session,
    file,
    onCompleted: (entry) => completed.push(entry),
  });

  const item = new FakeDownloadItem('ok.zip');
  session.emit('will-download', {}, item);
  item.state = 'completed';
  item.savePath = path.join(dir, 'ok.zip');
  item.emit('done', {}, 'completed');
  assert.equal(completed.length, 1);
  assert.equal(completed[0].filename, 'ok.zip');
  assert.equal(completed[0].state, 'completed');

  const cancelled = new FakeDownloadItem('no.zip');
  session.emit('will-download', {}, cancelled);
  cancelled.state = 'cancelled';
  cancelled.emit('done', {}, 'cancelled');
  assert.equal(completed.length, 1);
  downloads.dispose();
});

test('downloads marks in-flight entries interrupted after restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-downloads-test-'));
  const file = path.join(dir, 'downloads.json');
  fs.writeFileSync(
    file,
    JSON.stringify([
      {
        id: 'a',
        filename: 'a.bin',
        url: 'https://example.com/a.bin',
        path: '',
        totalBytes: 10,
        receivedBytes: 5,
        state: 'progressing',
        startedAt: 1,
        completedAt: 0,
      },
    ]),
  );
  const downloads = new Downloads({ session: new FakeSession(), file });
  assert.equal(downloads.list()[0].state, 'interrupted');
});

test('uniqueDownloadPath creates non-colliding sanitized names', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-downloads-path-'));
  const first = uniqueDownloadPath(dir, 'report?.zip');
  fs.writeFileSync(first, 'x');
  const second = uniqueDownloadPath(dir, 'report?.zip');
  const third = uniqueDownloadPath(dir, '../../evil.txt');
  assert.equal(path.basename(first), 'report_.zip');
  assert.equal(path.basename(second), 'report_ (1).zip');
  assert.equal(path.basename(third), 'evil.txt');
  assert.ok(third.startsWith(dir));
});
