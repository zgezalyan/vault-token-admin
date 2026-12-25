const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

function parseExpireTime(expireTime) {
  if (expireTime == null || expireTime === '') {
    return null;
  }
  const timestamp = Date.parse(expireTime);
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

function classifyExpiry(expireTime, now = Date.now()) {
  const timestamp = parseExpireTime(expireTime);

  if (timestamp === null) {
    return {
      status: 'healthy',
      remainingMs: Infinity,
      label: 'Never expires',
    };
  }

  if (timestamp === undefined) {
    return {
      status: 'unknown',
      remainingMs: null,
      label: 'Unknown expiry',
    };
  }

  const remainingMs = timestamp - now;
  if (remainingMs <= 0) {
    return {
      status: 'expired',
      remainingMs,
      label: 'Expired',
    };
  }

  if (remainingMs < TWO_WEEKS_MS) {
    return {
      status: 'soon',
      remainingMs,
      label: formatRemaining(remainingMs),
    };
  }

  return {
    status: 'healthy',
    remainingMs,
    label: formatRemaining(remainingMs),
  };
}

function formatRemaining(remainingMs) {
  const totalMinutes = Math.floor(Math.abs(remainingMs) / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (remainingMs <= 0) {
    if (days > 0) return `Expired ${days}d ago`;
    if (hours > 0) return `Expired ${hours}h ago`;
    return `Expired ${Math.max(minutes, 1)}m ago`;
  }

  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${Math.max(minutes, 1)}m left`;
}

function formatDurationSeconds(seconds) {
  if (seconds == null || seconds === '') return '—';
  const value = Number(seconds);
  if (!Number.isFinite(value)) return String(seconds);
  if (value <= 0) return '0s';

  const days = Math.floor(value / 86400);
  const hours = Math.floor((value % 86400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const secs = Math.floor(value % 60);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (secs && parts.length < 2) parts.push(`${secs}s`);
  return parts.join(' ') || '0s';
}

module.exports = {
  TWO_WEEKS_MS,
  classifyExpiry,
  formatRemaining,
  formatDurationSeconds,
  parseExpireTime,
};
