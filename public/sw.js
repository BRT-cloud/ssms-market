// SSMS 마켓 운영 종료용 서비스 워커.
// 기존 기기에 캐시된 옛 마켓 화면을 지우고, 스스로 등록 해제한 뒤 열린 창을 새 화면으로 다시 불러옵니다.
// fetch 핸들러는 두지 않아 어떤 요청도 가로채지 않습니다.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        // ignore
      }

      try {
        await self.registration.unregister();
      } catch {
        // ignore
      }

      try {
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        await Promise.all(
          clients.map((client) => {
            try {
              return Promise.resolve(client.navigate(client.url)).catch(() => undefined);
            } catch {
              return Promise.resolve();
            }
          })
        );
      } catch {
        // ignore
      }
    })()
  );
});
