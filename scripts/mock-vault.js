const http = require('http');

const PORT = Number(process.env.MOCK_VAULT_PORT || 8200);

function isoFromNow(ms) {
  return new Date(Date.now() + ms).toISOString();
}

const tokens = {
  'healthy-token': {
    display_name: 'healthy-service',
    expire_time: isoFromNow(30 * 24 * 60 * 60 * 1000),
    ttl: 30 * 24 * 60 * 60,
    renewable: true,
    policies: ['default', 'ci'],
    accessor: 'acc-healthy',
    path: 'auth/token/create',
    orphan: true,
    type: 'service',
    num_uses: 0,
  },
  'soon-token': {
    display_name: 'soon-service',
    expire_time: isoFromNow(5 * 24 * 60 * 60 * 1000),
    ttl: 5 * 24 * 60 * 60,
    renewable: true,
    policies: ['default'],
    accessor: 'acc-soon',
    path: 'auth/token/create',
    orphan: false,
    type: 'service',
    num_uses: 0,
  },
  'expired-token': {
    display_name: 'expired-service',
    expire_time: isoFromNow(-2 * 24 * 60 * 60 * 1000),
    ttl: 0,
    renewable: false,
    policies: ['default'],
    accessor: 'acc-expired',
    path: 'auth/token/create',
    orphan: false,
    type: 'service',
    num_uses: 0,
  },
};

const server = http.createServer((req, res) => {
  const token = req.headers['x-vault-token'];
  const record = tokens[token];

  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (!record) {
    send(403, { errors: ['permission denied'] });
    return;
  }

  if (req.method === 'GET' && req.url === '/v1/auth/token/lookup-self') {
    send(200, { data: { id: token, ...record } });
    return;
  }

  if (req.method === 'POST' && req.url === '/v1/auth/token/renew-self') {
    if (!record.renewable) {
      send(400, { errors: ['token is not renewable'] });
      return;
    }
    record.ttl = 21 * 24 * 60 * 60;
    record.expire_time = isoFromNow(record.ttl * 1000);
    send(200, {
      auth: {
        client_token: token,
        policies: record.policies,
        lease_duration: record.ttl,
        renewable: true,
      },
    });
    return;
  }

  send(404, { errors: ['unsupported path'] });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock Vault listening on http://127.0.0.1:${PORT}`);
  console.log('Tokens: healthy-token, soon-token, expired-token');
});
