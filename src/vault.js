const http = require('http');
const https = require('https');
const { URL } = require('url');

const REQUEST_TIMEOUT_MS = 15000;

const SAFE_PROPERTY_KEYS = [
  'accessor',
  'creation_time',
  'creation_ttl',
  'display_name',
  'entity_id',
  'expire_time',
  'explicit_max_ttl',
  'identity_policies',
  'issue_time',
  'meta',
  'num_uses',
  'orphan',
  'path',
  'period',
  'policies',
  'renewable',
  'ttl',
  'type',
];

function normalizeVaultAddress(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error('Vault address is required');
  }

  let value = input.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(value)) {
    value = `https://${value}`;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Vault address must be a valid URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Vault address must use http or https');
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (pathname === '/v1') {
    pathname = '';
  } else if (pathname.endsWith('/v1')) {
    pathname = pathname.slice(0, -3);
  }

  return `${parsed.origin}${pathname}`;
}

function sanitizeLookupData(data) {
  const source = data && typeof data === 'object' ? data : {};
  const properties = {};

  for (const key of SAFE_PROPERTY_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      properties[key] = source[key];
    }
  }

  return properties;
}

function vaultErrorMessage(statusCode, bodyText) {
  try {
    const parsed = JSON.parse(bodyText);
    if (Array.isArray(parsed.errors) && parsed.errors.length) {
      return parsed.errors.join('; ');
    }
  } catch {
    // Fall through to a generic HTTP error.
  }

  if (statusCode === 403) return 'Permission denied by Vault';
  if (statusCode === 400) return 'Vault rejected the request';
  return `Vault returned HTTP ${statusCode}`;
}

function requestJson({ address, skipTlsVerify, method, path, token, body }) {
  const base = normalizeVaultAddress(address);
  const url = new URL(`${base}${path}`);
  const payload = body == null ? null : Buffer.from(JSON.stringify(body), 'utf8');
  const transport = url.protocol === 'https:' ? https : http;

  const headers = {
    Accept: 'application/json',
    'X-Vault-Token': token,
  };

  if (payload) {
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = String(payload.length);
  }

  const options = {
    protocol: url.protocol,
    hostname: url.hostname,
    port: url.port || (url.protocol === 'https:' ? 443 : 80),
    path: `${url.pathname}${url.search}`,
    method,
    headers,
    timeout: REQUEST_TIMEOUT_MS,
  };

  if (url.protocol === 'https:' && skipTlsVerify) {
    options.rejectUnauthorized = false;
  }

  return new Promise((resolve, reject) => {
    const req = transport.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(vaultErrorMessage(res.statusCode, text)));
          return;
        }

        if (!text) {
          resolve({});
          return;
        }

        try {
          resolve(JSON.parse(text));
        } catch {
          reject(new Error('Vault returned a non-JSON response'));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('Vault request timed out'));
    });
    req.on('error', (error) => {
      if (error.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || error.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || error.code === 'SELF_SIGNED_CERT_IN_CHAIN') {
        reject(new Error('TLS certificate could not be verified. Enable skip TLS verification on the profile if this Vault uses a private certificate.'));
        return;
      }
      reject(new Error(error.message || 'Could not reach Vault'));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

async function lookupSelf({ address, skipTlsVerify, token }) {
  if (!token) throw new Error('Token is required');
  const response = await requestJson({
    address,
    skipTlsVerify,
    method: 'GET',
    path: '/v1/auth/token/lookup-self',
    token,
  });

  if (!response || typeof response.data !== 'object' || response.data == null) {
    throw new Error('Vault lookup-self response did not include token properties');
  }

  return sanitizeLookupData(response.data);
}

async function renewSelf({ address, skipTlsVerify, token }) {
  if (!token) throw new Error('Token is required');
  return requestJson({
    address,
    skipTlsVerify,
    method: 'POST',
    path: '/v1/auth/token/renew-self',
    token,
    body: {},
  });
}

module.exports = {
  SAFE_PROPERTY_KEYS,
  normalizeVaultAddress,
  sanitizeLookupData,
  lookupSelf,
  renewSelf,
};
