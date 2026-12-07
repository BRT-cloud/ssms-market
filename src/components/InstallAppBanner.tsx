import { Download, ExternalLink, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePwaInstall } from '../hooks/usePwaInstall';

const DISMISS_KEY = 'maeum_install_banner_dismissed_v1';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isIos: boolean;
  isKakaoInApp: boolean;
}

export function InstallGuideModal({
  open,
  onClose,
  isIos,
  isKakaoInApp,
}: InstallGuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EDE6DB] bg-[#FAF7F2] px-5 py-4">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#D96B4F]" />
            <h3 className="text-sm font-extrabold text-[#2C2420]">바탕화면에 앱 설치하기</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#786B62] hover:bg-white"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs leading-relaxed text-[#2C2420]">
          {isKakaoInApp ? (
            <div className="space-y-2.5 rounded-2xl bg-[#FFF8E6] p-4">
              <p className="font-extrabold text-[#9A6300]">
                카카오톡 안에서 열려 있어요!
              </p>
              <p>
                카카오톡 브라우저에서는 바탕화면 설치가 제한됩니다. 아래 순서로 기본 브라우저에서 열어주세요:
              </p>
              <ol className="list-inside list-decimal space-y-1.5 font-semibold text-[#2C2420]">
                <li className="flex items-center gap-1.5">
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#D96B4F]" />
                  화면 오른쪽 아래 <b>점 3개(⋮)</b> 또는 <b>공유</b> 버튼 누르기
                </li>
                <li>
                  <b>[다른 브라우저로 열기]</b> (Safari / Chrome) 선택
                </li>
                <li>열린 브라우저에서 <b>[바탕화면에 앱 설치]</b> 다시 누르기</li>
              </ol>
            </div>
          ) : isIos ? (
            <div className="space-y-3">
              <p className="font-bold text-[#2F6F5E]">아이폰 / 아이패드 (Safari) 설치 방법</p>
              <div className="space-y-2 rounded-2xl bg-[#FAF7F2] p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    1
                  </span>
                  <p>
                    Safari 화면 아래(또는 위)의 <Share className="inline h-3.5 w-3.5 text-[#2F6F5E]" />{' '}
                    <b>공유 버튼</b>을 누르세요.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    2
                  </span>
                  <p>
                    메뉴를 아래로 내려 <PlusSquare className="inline h-3.5 w-3.5 text-[#2F6F5E]" />{' '}
                    <b>[홈 화면에 추가]</b>를 누르세요.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    3
                  </span>
                  <p>
                    오른쪽 위 <b>[추가]</b>를 누르면 바탕화면에 「마음공방」 앱 아이콘이 생성됩니다!
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="font-bold text-[#2F6F5E]">안드로이드 / PC 브라우저 설치 방법</p>
              <div className="space-y-2 rounded-2xl bg-[#FAF7F2] p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    1
                  </span>
                  <p>
                    Chrome / Edge 브라우저 오른쪽 위 <MoreVertical className="inline h-3.5 w-3.5" />{' '}
                    <b>메뉴(⋮)</b> 또는 주소창 오른쪽 <b>설치 아이콘</b>을 누르세요.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D96B4F] text-[11px] font-bold text-white">
                    2
                  </span>
                  <p>
                    <b>[앱 설치]</b> 또는 <b>[홈 화면에 추가]</b>를 선택하세요.
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#786B62]">
                ※ 참고: 스마트폰에서 테스트 중이거나 HTTPS 배포 주소로 접속하면 버튼 클릭 한 번으로 바로 설치 창이 뜹니다.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl bg-[#2C2420] py-3 text-xs font-bold text-white hover:bg-black"
          >
            확인했어요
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
  const { isStandalone, isIos, isKakaoInApp, triggerInstall } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isStandalone) return null;

  const handleClick = async () => {
    const result = await triggerInstall();
    if (result === 'guide') {
      setGuideOpen(true);
    }
  };

  return (
    <>
      {variant === 'pill' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`inline-flex items-center gap-1.5 rounded-xl border border-[#D96B4F]/40 bg-[#FFF4F1] px-3 py-2 text-xs font-bold text-[#D96B4F] hover:bg-[#FFE9E3] ${className}`}
        >
          <Download className="h-3.5 w-3.5" />
          바탕화면에 앱 설치
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl border border-[#EDE6DB] bg-white px-4 py-3 text-xs font-bold text-[#2C2420] shadow-2xs transition hover:border-[#D96B4F]/50 hover:bg-[#FFF9F7] ${className}`}
        >
          <Download className="h-4 w-4 text-[#D96B4F]" />
          <span>바탕화면에 「마음공방」 앱 설치하기</span>
        </button>
      )}

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIos={isIos}
        isKakaoInApp={isKakaoInApp}
      />
    </>
  );
}

export function InstallAppBanner() {
  const { isStandalone, isIos, isKakaoInApp, triggerInstall } = usePwaInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);

  if (isStandalone || dismissed) return null;

  const handleInstallClick = async () => {
    const result = await triggerInstall();
    if (result === 'guide') {
      setGuideOpen(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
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
              바탕화면에 앱으로 추가하기
            </p>
            <p className="truncate text-[11px] text-[#786B62]">
              아이콘 하나로 1초 만에 퀴즈·QR결제 실행!
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex items-center gap-1 rounded-xl bg-[#D96B4F] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#C0563B]"
          >
            <Download className="h-3 w-3" />
            설치
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-lg p-1 text-[#786B62] hover:bg-[#FAF7F2]"
            aria-label="배너 닫기"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIos={isIos}
        isKakaoInApp={isKakaoInApp}
      />
    </>
  );
}
