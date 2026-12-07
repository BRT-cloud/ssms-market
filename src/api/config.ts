import type { ConnectionConfig } from '../types';

const CONFIG_STORAGE_KEY = 'maeum_craft_connection_v1';
const SESSION_TOKEN_KEY = 'maeum_craft_session_token_v1';

const ENV_GAS_URL = (import.meta.env.VITE_GAS_API_URL || '').trim();
const ENV_SECRET = (import.meta.env.VITE_APP_SECRET || '').trim();

export function getConnectionConfig(): ConnectionConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConnectionConfig>;
      const gasUrl = (parsed.gasUrl ?? ENV_GAS_URL).trim();
      const mode = parsed.mode === 'gas' && gasUrl ? 'gas' : 'demo';
      return {
        mode,
        gasUrl,
        appSecret: (parsed.appSecret ?? ENV_SECRET).trim(),
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    mode: ENV_GAS_URL ? 'gas' : 'demo',
    gasUrl: ENV_GAS_URL,
    appSecret: ENV_SECRET,
  };
}

export function saveConnectionConfig(config: ConnectionConfig): void {
  localStorage.setItem(
    CONFIG_STORAGE_KEY,
    JSON.stringify({
      mode: config.mode === 'gas' && config.gasUrl.trim() ? 'gas' : 'demo',
      gasUrl: config.gasUrl.trim(),
      appSecret: config.appSecret.trim(),
    })
  );
}

export function getStoredToken(): string {
  return localStorage.getItem(SESSION_TOKEN_KEY) || '';
}

export function setStoredToken(token: string): void {
  if (token) {
    localStorage.setItem(SESSION_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(SESSION_TOKEN_KEY);
  }
}
