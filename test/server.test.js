'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('../src/server');

async function withServer(fn) {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await fn(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve())); }
}

test('GET /health returns healthy JSON', async () => {
  await withServer(async base => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok', service: 'ec2-cicd-node-lab' });
  });
});
test('GET / returns the web page', async () => {
  await withServer(async base => {
    const response = await fetch(base);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /CI\/CD успішно налаштовано/);
  });
});
test('unknown paths return 404', async () => {
  await withServer(async base => {
    const response = await fetch(`${base}/missing`);
    assert.equal(response.status, 404);
  });
});
