import type { ConnectionConfig } from '../types';

const CONFIG_STORAGE_KEY = 'maeum_craft_connection_v1';
const SESSION_TOKEN_KEY = 'maeum_craft_session_token_v1';

// 현재 운영 중인 최신 Google Apps Script 웹 앱 URL (Vercel의 이전 환경변수 캐시보다 우선 적용)
const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbwcNjCiublDi_MtV67PRGtrt64uttwRAnq4MYDY191Pxh1-_4z4P0SX2OR1SW83BHSY/exec';
const ENV_GAS_URL = DEFAULT_GAS_URL;
const ENV_SECRET = (import.meta.env.VITE_APP_SECRET || '').trim();

export function isConnectionSettingsAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  // 기본 UI에서는 연동 설정을 숨기고, URL에 ?settings=1 을 직접 붙였을 때만 개발/관리용으로 허용
  return new URLSearchParams(window.location.search).get('settings') === '1';
}

export function getConnectionConfig(): ConnectionConfig {
  // 연동 설정이 숨겨진 일반 운영 모드에서는 항상 배포된 기본 GAS URL을 사용 (이전 URL 캐시 방지)
  if (ENV_GAS_URL && !isConnectionSettingsAllowed()) {
    return {
      mode: 'gas',
      gasUrl: ENV_GAS_URL,
      appSecret: ENV_SECRET,
    };
  }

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
