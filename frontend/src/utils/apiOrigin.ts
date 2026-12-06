export const RENDER_API_ORIGIN = 'https://wson-staging-api.onrender.com';

export function resolveApiOrigin(configured: string | undefined, development: boolean, developmentHost: string) {
  const value = configured?.trim() || (development ? `http://${developmentHost}:8000` : RENDER_API_ORIGIN);
  const match = /^(https?):\/\/(\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(:\d{1,5})?\/?$/i.exec(value);
  if (!match) return null;

  const [, scheme, hostname, port = ''] = match;
  const host = hostname.toLowerCase();
  if (host.endsWith('.invalid')) return null;
  if (port && (Number(port.slice(1)) < 1 || Number(port.slice(1)) > 65535)) return null;
  if (!development && (scheme.toLowerCase() !== 'https' || !host.includes('.') ||
      /(?:^|\.)localhost$/.test(host) || /^[\d.]+$/.test(host) || host.startsWith('['))) return null;
  return { origin: `${scheme.toLowerCase()}://${host}${port}`, host: host + port };
}
