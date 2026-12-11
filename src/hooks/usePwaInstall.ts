import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __maeumDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const matchStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const navStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(matchStandalone || navStandalone);
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__maeumDeferredInstallPrompt ?? null : null
  );
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkIsStandalone());
  const [justInstalled, setJustInstalled] = useState(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);
  const isKakaoInApp = /kakaotalk/i.test(ua);
  const isOtherInApp =
    !isKakaoInApp && /naver|band|line|instagram|fban|fbav|daumapps|kakaostory/i.test(ua);
  const isInAppBrowser = isKakaoInApp || isOtherInApp;

  useEffect(() => {
    const syncFromWindow = () => {
      if (window.__maeumDeferredInstallPrompt) {
        setDeferredPrompt(window.__maeumDeferredInstallPrompt);
      }
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      window.__maeumDeferredInstallPrompt = evt;
      setDeferredPrompt(evt);
    };

    const handleInstalled = () => {
      window.__maeumDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
      setJustInstalled(true);
    };

    syncFromWindow();
    window.addEventListener('maeum-install-ready', syncFromWindow);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('maeum-install-ready', syncFromWindow);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'guide'> => {
    const promptEvt = deferredPrompt || window.__maeumDeferredInstallPrompt;
    if (!promptEvt) {
      return 'guide';
    }
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      window.__maeumDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setJustInstalled(true);
      }
      return choice.outcome;
    } catch {
      return 'guide';
    }
  }, [deferredPrompt]);

  // 카카오톡/인앱 브라우저에서 점 3개 메뉴 없이 버튼 한 번으로 크롬·사파리로 바로 전환
  const openInExternalBrowser = useCallback(() => {
    if (typeof window === 'undefined') return;
    const currentUrl = window.location.href;
    if (isKakaoInApp) {
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(currentUrl)}`;
      return;
    }
    if (isAndroid) {
      const stripped = currentUrl.replace(/^https?:\/\//i, '');
      const scheme = currentUrl.startsWith('https') ? 'https' : 'http';
      window.location.href = `intent://${stripped}#Intent;scheme=${scheme};package=com.android.chrome;end`;
      return;
    }
    window.open(currentUrl, '_blank', 'noopener,noreferrer');
  }, [isAndroid, isKakaoInApp]);

  // 앱을 설치하지 않아도 링크를 편하게 저장/공유할 수 있도록 지원
  const shareOrCopyUrl = useCallback(async (): Promise<'shared' | 'copied' | 'failed'> => {
    if (typeof window === 'undefined') return 'failed';
    const url = window.location.origin;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: '사.사 (사람을 사랑하자) · 우리반 공예품 QR 코인 마켓',
          text: '장애인식개선 퀴즈로 코인을 모으고 공예품을 QR로 구매해 보세요!',
          url,
        });
        return 'shared';
      } catch {
        // 사용자가 공유 창을 닫은 경우 클립보드 복사로 폴백하지 않음
        return 'failed';
      }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(url);
        return 'copied';
      } catch {
        return 'failed';
      }
    }
    return 'failed';
  }, []);

  return {
    canPrompt: Boolean(deferredPrompt),
    isIos,
    isAndroid,
    isKakaoInApp,
    isInAppBrowser,
    isStandalone: isStandalone || justInstalled,
    triggerInstall,
    openInExternalBrowser,
    shareOrCopyUrl,
  };
}
