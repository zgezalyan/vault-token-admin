const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('../src/store');

function makeStore() {
  const filePath = path.join(os.tmpdir(), `vault-token-admin-${Date.now()}-${Math.random()}.json`);
  const store = createStore({
    filePath,
    encrypt: (value) => Buffer.from(`enc:${value}`).toString('base64'),
    decrypt: (value) => Buffer.from(value, 'base64').toString('utf8').replace(/^enc:/, ''),
  });
  return { store, filePath };
}

describe('store', () => {
  let store;
  let filePath;

  beforeEach(() => {
    ({ store, filePath } = makeStore());
  });

  it('creates a profile with a default folder and stores tokens without exposing secrets', () => {
    store.createProfile({ name: 'Prod', address: 'https://vault.example:8200' });
    const profile = store.getPublicState().profiles[0];
    assert.equal(profile.folders[0].name, 'Default');

    store.addToken(profile.id, profile.folders[0].id, {
      name: 'ci',
      token: 'hvs.secret',
      properties: { expire_time: '2027-01-01T00:00:00Z', ttl: 10 },
    });

    const publicToken = store.getPublicState().profiles[0].folders[0].tokens[0];
    assert.equal(publicToken.name, 'ci');
    assert.equal(publicToken.token, undefined);
    assert.equal(store.getTokenSecret(publicToken.id), 'hvs.secret');

    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    assert.equal(JSON.stringify(raw).includes('hvs.secret'), false);
  });
});
