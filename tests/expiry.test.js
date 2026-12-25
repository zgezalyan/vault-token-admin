const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { classifyExpiry, TWO_WEEKS_MS } = require('../src/expiry');

describe('classifyExpiry', () => {
  const now = Date.parse('2026-12-25T12:00:00.000Z');

  it('marks tokens with at least two weeks remaining as healthy', () => {
    const expire = new Date(now + TWO_WEEKS_MS).toISOString();
    assert.equal(classifyExpiry(expire, now).status, 'healthy');
  });

  it('marks tokens with less than two weeks remaining as soon', () => {
    const expire = new Date(now + TWO_WEEKS_MS - 1000).toISOString();
    assert.equal(classifyExpiry(expire, now).status, 'soon');
  });

  it('marks expired tokens as expired', () => {
    const expire = new Date(now - 1000).toISOString();
    assert.equal(classifyExpiry(expire, now).status, 'expired');
  });

  it('treats missing expire_time as never expiring', () => {
    assert.equal(classifyExpiry(null, now).status, 'healthy');
    assert.equal(classifyExpiry('', now).label, 'Never expires');
  });
});
