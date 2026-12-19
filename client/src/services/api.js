const invalidResponse = 'The server returned an invalid response.';
const requestFailed = 'Request failed. Please try again.';

const hasId = (row) => typeof row?._id === 'string' && row._id.length > 0;
const records = (rows) => Array.isArray(rows) && rows.every(hasId);
const isPage = (data) =>
  records(data.items) &&
  Number.isInteger(data.page) &&
  data.page > 0 &&
  typeof data.hasMore === 'boolean';

function validData(path, method, data) {
  if (data === null || typeof data !== 'object') return false;
  const [, resource, id, child] = path.split('?')[0].split('/');
  if (resource === 'auth') return typeof data.token === 'string' && data.token.trim().length > 0;
  if (resource === 'dashboard') {
    return (
      records(data.services) &&
      records(data.history) &&
      records(data.recent) &&
      [
        'serviceCount',
        'openIncidents',
        'totalChecks',
        'unknownChecks',
        'conclusiveChecks',
        'successfulChecks',
      ].every((key) => Number.isInteger(data[key])) &&
      [data.uptime, data.averageMs].every((value) => value === null || Number.isFinite(value))
    );
  }
  if (resource === 'incidents') return isPage(data);
  if (resource === 'services') {
    if (child === 'checks' && method === 'GET') return hasId(data.service) && isPage(data);
    if (!id && method === 'GET') return records(data);
    return hasId(data);
  }
  return true;
}

export function apiClient(token, onExpired) {
  return async (path, options = {}) => {
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api' + path, {
      ...options,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (response.status === 401 && token) onExpired();
    const method = (options.method || 'GET').toUpperCase();
    if (response.status === 204 && method === 'DELETE') return;
    let payload;
    try {
      payload = await response.json();
    } catch (err) {
      if (err.name === 'AbortError' || options.signal?.aborted) throw err;
      throw Error(response.ok ? invalidResponse : requestFailed, { cause: err });
    }
    if (!response.ok)
      throw Error(
        typeof payload?.error === 'string' && payload.error ? payload.error : requestFailed,
      );
    if (method === 'DELETE' || !validData(path, method, payload?.data))
      throw Error(invalidResponse);
    return payload.data;
  };
}
