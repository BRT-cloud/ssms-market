import {
  Check,
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  Share2,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { usePwaInstall } from '../hooks/usePwaInstall';

const DISMISS_KEY = 'maeum_install_banner_dismissed_v2';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isIos: boolean;
  isInAppBrowser: boolean;
  isKakaoInApp: boolean;
  onOpenExternal: () => void;
  onShareLink: () => Promise<void>;
  copiedNotice: boolean;
}

export function InstallGuideModal({
  open,
  onClose,
  isIos,
  isInAppBrowser,
  isKakaoInApp,
  onOpenExternal,
  onShareLink,
  copiedNotice,
}: InstallGuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EDE6DB] bg-[#FAF7F2] px-5 py-4">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#D96B4F]" />
            <h3 className="text-sm font-extrabold text-[#2C2420]">홈 화면에 바로 추가하기</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#786B62] hover:bg-white"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs leading-relaxed text-[#2C2420]">
          <div className="rounded-2xl bg-[#E6F4EF] px-3.5 py-2.5 text-[#1F5647]">
            <p className="font-bold">앱을 깔지 않아도 지금 웹에서 100% 이용 가능해요!</p>
            <p className="mt-0.5 text-[11px] opacity-90">
              로그인 상태가 30일간 유지되므로, 편하신 방법(웹 바로 사용 또는 아이콘 추가)을 선택하세요.
            </p>
          </div>

          {isInAppBrowser ? (
            <div className="space-y-2.5 rounded-2xl bg-[#FFF8E6] p-4">
              <p className="font-extrabold text-[#9A6300]">
                {isKakaoInApp ? '카카오톡 안에서 열려 있어요' : '앱 내 브라우저에서 열려 있어요'}
              </p>
              <p>
                아래 버튼을 누르면 바로 크롬/사파리로 열리며, 거기서 <b>원터치 앱 다운로드</b>가 가능합니다.
              </p>
              <button
                type="button"
                onClick={onOpenExternal}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#D96B4F] py-3 text-xs font-bold text-white hover:bg-[#C0563B]"
              >
                <ExternalLink className="h-4 w-4" />
                기본 브라우저(Chrome/Safari)로 바로 열기
              </button>
            </div>
          ) : isIos ? (
            <div className="space-y-2.5">
              <p className="font-bold text-[#2F6F5E]">아이폰 / 아이패드 (Safari) 홈 화면 추가</p>
              <div className="space-y-2 rounded-2xl bg-[#FAF7F2] p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    1
                  </span>
                  <p>
                    Safari 아래쪽 <Share className="inline h-3.5 w-3.5 text-[#2F6F5E]" />{' '}
                    <b>공유 버튼</b>을 누르세요.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    2
                  </span>
                  <p>
                    <PlusSquare className="inline h-3.5 w-3.5 text-[#2F6F5E]" />{' '}
                    <b>[홈 화면에 추가]</b> → <b>[추가]</b>를 누르면 완료!
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl bg-[#FAF7F2] p-3.5">
              <p className="font-bold text-[#2F6F5E]">이미 설치되어 있거나 웹에서 바로 사용 중이에요</p>
              <p className="text-[#786B62]">
                안드로이드 Chrome에서 주소창 오른쪽 <b>설치 아이콘</b>을 누르거나, 지금 웹 화면을 즐겨찾기해 바로 사용하실 수 있습니다.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => void onShareLink()}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#EDE6DB] bg-white py-2.5 text-xs font-bold text-[#2C2420] hover:bg-[#FAF7F2]"
          >
            {copiedNotice ? (
              <>
                <Check className="h-4 w-4 text-[#2F6F5E]" />
                주소가 복사되었어요! 나에게 보내두세요
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4 text-[#2F6F5E]" />
                웹 주소 공유 / 복사해두기 (설치 없이 이용)
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl bg-[#2C2420] py-3 text-xs font-bold text-white hover:bg-black"
          >
            웹에서 계속 사용하기
          </button>
        </div>
      </div>
    </div>
  );
}

interface InstallAppButtonProps {
  variant?: 'card' | 'pill';
  className?: string;
}

export function InstallAppButton({ variant = 'card', className = '' }: InstallAppButtonProps) {
  const {
    canPrompt,
    isStandalone,
    isIos,
    isInAppBrowser,
    isKakaoInApp,
    triggerInstall,
    openInExternalBrowser,
    shareOrCopyUrl,
  } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  if (isStandalone) return null;

  const handleClick = async () => {
    if (canPrompt) {
      const result = await triggerInstall();
      if (result === 'guide') setGuideOpen(true);
      return;
    }
    if (isInAppBrowser) {
      openInExternalBrowser();
      return;
    }
    setGuideOpen(true);
  };

  const handleShareLink = async () => {
    const res = await shareOrCopyUrl();
    if (res === 'copied') {
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2500);
    }
  };

  const label = canPrompt
    ? '버튼 한 번으로 폰에 앱 바로 다운'
    : isInAppBrowser
      ? '기본 브라우저로 열기 (바로 앱 다운)'
      : '홈 화면에 아이콘 추가 / 주소 저장';

  const pillLabel = canPrompt ? '앱 바로 다운' : isInAppBrowser ? '외부 브라우저' : '홈 화면 추가';

  return (
    <>
      {variant === 'pill' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`inline-flex items-center gap-1.5 rounded-xl border border-[#D96B4F]/40 bg-[#FFF4F1] px-3 py-2 text-xs font-bold text-[#D96B4F] hover:bg-[#FFE9E3] ${className}`}
        >
          {isInAppBrowser && !canPrompt ? (
            <ExternalLink className="h-3.5 w-3.5" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {pillLabel}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xs transition ${
            canPrompt
              ? 'border-[#D96B4F] bg-[#FFF4F1] text-[#C0563B] hover:bg-[#FFE8E0]'
              : 'border-[#EDE6DB] bg-white text-[#2C2420] hover:border-[#D96B4F]/50 hover:bg-[#FFF9F7]'
          } ${className}`}
        >
          {canPrompt ? (
            <Download className="h-4 w-4 text-[#D96B4F]" />
          ) : isInAppBrowser ? (
            <ExternalLink className="h-4 w-4 text-[#D96B4F]" />
          ) : (
            <Sparkles className="h-4 w-4 text-[#D96B4F]" />
          )}
          <span>{label}</span>
        </button>
      )}

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIos={isIos}
        isInAppBrowser={isInAppBrowser}
        isKakaoInApp={isKakaoInApp}
        onOpenExternal={openInExternalBrowser}
        onShareLink={handleShareLink}
        copiedNotice={copiedNotice}
      />
    </>
  );
}

export function InstallAppBanner() {
  const {
    canPrompt,
    isStandalone,
    isIos,
    isInAppBrowser,
    isKakaoInApp,
    triggerInstall,
    openInExternalBrowser,
    shareOrCopyUrl,
  } = usePwaInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  // 설치 프롬프트가 가능한 환경이거나 인앱 브라우저일 때만 배너 표시 (일반 웹 사용자는 방해하지 않음)
  if (isStandalone || dismissed || (!canPrompt && !isInAppBrowser && !isIos)) return null;

  const handleInstallClick = async () => {
    if (canPrompt) {
      const result = await triggerInstall();
      if (result === 'guide') setGuideOpen(true);
      return;
    }
    if (isInAppBrowser) {
      openInExternalBrowser();
      return;
    }
    setGuideOpen(true);
  };

  const handleShareLink = async () => {
    const res = await shareOrCopyUrl();
    if (res === 'copied') {
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2500);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      <div className="relative flex items-center justify-between gap-3 rounded-2xl border border-[#D96B4F]/30 bg-white px-4 py-3 shadow-2xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF4F1] text-[#D96B4F]">
            <Smartphone className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-[#2C2420]">
              {canPrompt
                ? '버튼 한 번으로 폰에 앱 바로 받기'
                : isInAppBrowser
                  ? '기본 브라우저로 열면 더 편해요'
                  : '홈 화면에 아이콘 추가하기'}
            </p>
            <p className="truncate text-xs text-[#786B62]">
              {canPrompt
                ? '설치 없이 웹에서도 그대로 사용 가능해요'
                : '설치 안 해도 지금 웹에서 바로 사용 가능해요'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex items-center gap-1 rounded-xl bg-[#D96B4F] px-3 py-2 text-xs font-bold text-white hover:bg-[#C0563B]"
          >
            {canPrompt ? (
              <>
                <Download className="h-3.5 w-3.5" />
                바로 다운
              </>
            ) : isInAppBrowser ? (
              <>
                <ExternalLink className="h-3.5 w-3.5" />
                브라우저 열기
              </>
            ) : (
              <>
                <PlusSquare className="h-3.5 w-3.5" />
                방법 보기
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-lg p-1.5 text-[#786B62] hover:bg-[#FAF7F2]"
            aria-label="설치 안내 배너 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIos={isIos}
        isInAppBrowser={isInAppBrowser}
        isKakaoInApp={isKakaoInApp}
        onOpenExternal={openInExternalBrowser}
        onShareLink={handleShareLink}
        copiedNotice={copiedNotice}
      />
    </>
  );
}
