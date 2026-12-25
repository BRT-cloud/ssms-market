import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

/**
 * SSMS 마켓 운영 종료 처리.
 * 새 서비스 워커는 등록하지 않고, 기존에 등록되어 있던 서비스 워커와 캐시를 정리합니다.
 * 오류는 조용히 무시하여 안내 화면 표시를 막지 않습니다.
 */
async function cleanupLegacyServiceWorker() {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch {
    // ignore
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // ignore
  }
}

void cleanupLegacyServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
