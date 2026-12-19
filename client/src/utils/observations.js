export const stamp = (value) => (value ? new Date(value).toLocaleString() : '\u2014');
export const percent = (value) => (value == null ? 'No conclusive checks' : value.toFixed(1) + '%');
export const milliseconds = (value) => (value == null ? '\u2014' : Math.round(value) + ' ms');

export const healthStates = ['Healthy', 'Unhealthy', 'Unknown', 'Pending'];
export function healthLabel(check) {
  if (!check) return 'Pending';
  if (check.healthy == null) return 'Unknown';
  return check.healthy ? 'Healthy' : 'Unhealthy';
}
