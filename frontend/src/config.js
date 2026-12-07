/**
 * Central configuration for API and WebSocket URLs: the single source of truth.
 *
 * Frontend runs on port 3000, backend on port 5001. The backend URL is worked
 * out from the address the page was opened at, so one build works everywhere:
 *   http://localhost:3000                     -> http://localhost:5001
 *   http://192.168.1.20:3000                  -> http://192.168.1.20:5001
 *   https://<name>-3000.<region>.devtunnels.ms -> https://<name>-5001.<region>.devtunnels.ms
 *   https://<domain> (nginx on 80/443)        -> same origin (nginx forwards /api to the backend)
 *
 * Set REACT_APP_API_BASE_URL at build time only to force one fixed backend URL.
 */

export const FRONTEND_PORT = '3000';
export const BACKEND_PORT = '5001';

function resolveApiBase() {
  const explicit = (process.env.REACT_APP_API_BASE_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  if (typeof window === 'undefined') return `http://localhost:${BACKEND_PORT}`;
  const { protocol, hostname, port, origin } = window.location;

  // Port-forwarding tunnels put the port in the host name: <name>-3000.<region>.devtunnels.ms
  const tunnel = hostname.replace(new RegExp(`-${FRONTEND_PORT}\\.`), `-${BACKEND_PORT}.`);
  if (tunnel !== hostname) return `${protocol}//${tunnel}`;

  // Frontend on :3000 -> backend on the same host, :5001
  if (port === FRONTEND_PORT) return `${protocol}//${hostname}:${BACKEND_PORT}`;

  // Served by nginx on 80/443, which proxies /api and /socket.io to the backend
  return origin;
}

export const API_BASE = resolveApiBase();
export const SOCKET_URL = API_BASE;

console.log('[config] API:', API_BASE, '| Socket:', SOCKET_URL, '| Env:', process.env.NODE_ENV);

const config = {
  API_BASE,
  SOCKET_URL,
};

export default config;
