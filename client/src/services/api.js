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
    if (response.status === 204) return;
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(payload.error || 'Request failed. Please try again.');
    return payload.data;
  };
}
