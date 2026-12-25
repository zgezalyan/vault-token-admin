const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { lookupSelf, renewSelf, normalizeVaultAddress, sanitizeLookupData } = require('../src/vault');

function isoFromNow(ms) {
  return new Date(Date.now() + ms).toISOString();
}

describe('vault helpers', () => {
  it('normalizes vault addresses', () => {
    assert.equal(normalizeVaultAddress('127.0.0.1:8200'), 'https://127.0.0.1:8200');
    assert.equal(normalizeVaultAddress('http://127.0.0.1:8200/'), 'http://127.0.0.1:8200');
    assert.equal(normalizeVaultAddress('https://vault.example:8200/v1'), 'https://vault.example:8200');
  });

  it('strips the token id from lookup data', () => {
    const sanitized = sanitizeLookupData({
      id: 'hvs.secret-token',
      expire_time: '2027-01-01T00:00:00Z',
      ttl: 100,
      policies: ['default'],
    });
    assert.equal(sanitized.id, undefined);
    assert.equal(sanitized.expire_time, '2027-01-01T00:00:00Z');
    assert.deepEqual(sanitized.policies, ['default']);
  });
});

describe('vault HTTP API', () => {
  let server;
  let address;
  const tokens = {
    'good-token': {
      expire_time: isoFromNow(30 * 24 * 60 * 60 * 1000),
      ttl: 30 * 24 * 60 * 60,
      renewable: true,
      display_name: 'good',
      policies: ['default'],
    },
  };

  before(async () => {
    server = http.createServer((req, res) => {
      const token = req.headers['x-vault-token'];
      if (!tokens[token]) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ errors: ['permission denied'] }));
        return;
      }

      if (req.method === 'GET' && req.url === '/v1/auth/token/lookup-self') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: { id: token, ...tokens[token] } }));
        return;
      }

      if (req.method === 'POST' && req.url === '/v1/auth/token/renew-self') {
        tokens[token].expire_time = isoFromNow(40 * 24 * 60 * 60 * 1000);
        tokens[token].ttl = 40 * 24 * 60 * 60;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ auth: { client_token: token, lease_duration: tokens[token].ttl, renewable: true } }));
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    address = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('looks up token properties with X-Vault-Token', async () => {
    const properties = await lookupSelf({ address, token: 'good-token' });
    assert.equal(properties.display_name, 'good');
    assert.equal(properties.id, undefined);
    assert.ok(properties.expire_time);
  });

  it('renews a token and lookup-self sees the new expiry', async () => {
    const before = await lookupSelf({ address, token: 'good-token' });
    await renewSelf({ address, token: 'good-token' });
    const after = await lookupSelf({ address, token: 'good-token' });
    assert.ok(Date.parse(after.expire_time) > Date.parse(before.expire_time));
  });

  it('surfaces Vault permission errors', async () => {
    await assert.rejects(() => lookupSelf({ address, token: 'bad-token' }), /permission denied/);
  });
});
