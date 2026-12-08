import { getConnectionConfig, getStoredToken } from './config';

interface GasApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export class ApiError extends Error {
  isAuthError: boolean;
  constructor(message: string, isAuthError = false) {
    super(message);
    this.name = 'ApiError';
    this.isAuthError = isAuthError;
  }
}

function isAuthErrorMessage(msg: string): boolean {
  return /로그인이 필요|세션이 만료|사용자 정보를 찾을 수 없|권한이 필요|선생님 계정으로 로그인/.test(msg);
}

export async function callGasAction<T>(
  action: string,
  payload: Record<string, unknown> = {},
  overrideConfig?: { gasUrl: string; appSecret?: string }
): Promise<T> {
  const config = getConnectionConfig();
  const targetUrl = (overrideConfig?.gasUrl ?? config.gasUrl).trim();
  const secret = (overrideConfig?.appSecret ?? config.appSecret).trim();

  if (!targetUrl) {
    throw new Error('Google Apps Script 웹 앱 URL이 설정되지 않았습니다.');
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 20000);

  try {
    // GAS CORS preflight 우회를 위해 반드시 text/plain;charset=utf-8 사용
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        token: getStoredToken(),
        secret,
        payload,
      }),
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`서버 응답 오류 (${res.status})`);
    }

    const text = await res.text();
    let parsed: GasApiResponse<T>;
    try {
      parsed = JSON.parse(text) as GasApiResponse<T>;
    } catch {
      throw new Error(
        'Google Apps Script 응답을 해석하지 못했습니다. 웹 앱 배포 시 액세스 권한을 [모든 사용자]로 설정했는지 확인해 주세요.'
      );
    }

    if (!parsed.ok) {
      const msg = parsed.error || '요청 처리 중 오류가 발생했습니다.';
      throw new ApiError(msg, isAuthErrorMessage(msg));
    }

    return parsed.data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('서버 응답 시간이 초과되었습니다. 네트워크 상태를 확인 후 다시 시도해 주세요.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function testGasConnection(gasUrl: string, appSecret = ''): Promise<{
  service: string;
  version: string;
  sheetsReady: boolean;
}> {
  return callGasAction('health', {}, { gasUrl, appSecret });
}
