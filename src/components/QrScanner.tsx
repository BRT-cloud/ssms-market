import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Keyboard, RefreshCw } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

interface QrScannerProps {
  onScan: (decodedText: string) => void;
  title?: string;
  helperText?: string;
  allowManualInput?: boolean;
  manualPlaceholder?: string;
  quickDemoOptions?: Array<{ label: string; value: string }>;
}

export function QrScanner({
  onScan,
  title = '카메라 QR 스캔',
  helperText = 'QR 코드를 네모 영역 안에 비춰 주세요.',
  allowManualInput = false,
  manualPlaceholder = 'QR 코드가 안 찍히면 코드를 직접 입력하세요',
  quickDemoOptions,
}: QrScannerProps) {
  const readerId = useId().replace(/:/g, '_');
  const containerId = `qr-reader-${readerId}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const runningRef = useRef(false);
  const lastScanRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualValue, setManualValue] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const stopScanner = async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner && runningRef.current) {
      runningRef.current = false;
      try {
        await scanner.stop();
      } catch {
        // ignore stop errors on unmount
      }
    }
    if (scanner) {
      try {
        scanner.clear();
      } catch {
        // ignore clear errors
      }
    }
    setCameraActive(false);
  };

  const startScanner = async (mode: 'environment' | 'user') => {
    await stopScanner();
    setCameraError('');

    const el = document.getElementById(containerId);
    if (!el) return;

    const scanner = new Html5Qrcode(containerId, { verbose: false });
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: mode },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        },
        (decodedText) => {
          const now = Date.now();
          if (
            lastScanRef.current.text === decodedText &&
            now - lastScanRef.current.time < 1800
          ) {
            return;
          }
          lastScanRef.current = { text: decodedText, time: now };
          onScanRef.current(decodedText);
        },
        () => {
          // frame without QR - ignore
        }
      );
      if (scannerRef.current === scanner) {
        runningRef.current = true;
        setCameraActive(true);
      } else {
        await scanner.stop().catch(() => undefined);
      }
    } catch {
      runningRef.current = false;
      setCameraActive(false);
      setCameraError(
        allowManualInput
          ? '카메라를 열 수 없습니다. 브라우저 카메라 권한을 허용하거나 아래 코드 입력을 이용해 주세요.'
          : '카메라를 열 수 없습니다. 브라우저 설정에서 카메라 권한을 허용한 뒤 다시 시도해 주세요.'
      );
    }
  };

  useEffect(() => {
    let mounted = true;
    const timer = window.setTimeout(() => {
      if (mounted) {
        void startScanner(facingMode);
      }
    }, 150);

    return () => {
      mounted = false;
      window.clearTimeout(timer);
      void stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualValue.trim();
    if (!trimmed) return;
    onScan(trimmed);
    setManualValue('');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#2C2420]">
          <Camera className="h-4 w-4 text-[#D96B4F]" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
          className="inline-flex items-center gap-1 rounded-lg border border-[#EDE6DB] bg-white px-2.5 py-1 text-xs font-medium text-[#786B62] hover:bg-[#FAF7F2]"
        >
          <RefreshCw className="h-3 w-3" />
          카메라 전환
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-[#EDE6DB] bg-[#2C2420]/95">
        <div id={containerId} className="min-h-[240px] w-full" />
        {!cameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#2C2420]/90 p-5 text-center text-white">
            <CameraOff className="h-8 w-8 text-[#E8A838]" />
            <p className="text-xs leading-relaxed text-white/85">
              {cameraError || '카메라를 준비하고 있습니다...'}
            </p>
            <button
              type="button"
              onClick={() => void startScanner(facingMode)}
              className="mt-1 rounded-xl bg-[#D96B4F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#C0563B]"
            >
              카메라 다시 시도
            </button>
          </div>
        )}
      </div>

      <p className="text-center text-xs text-[#786B62]">{helperText}</p>

      {allowManualInput && (
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Keyboard className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#786B62]" />
            <input
              type="text"
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value)}
              placeholder={manualPlaceholder}
              className="w-full rounded-xl border border-[#EDE6DB] bg-white py-2.5 pr-3 pl-9 text-xs text-[#2C2420] outline-none focus:border-[#D96B4F]"
            />
          </div>
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-[#2F6F5E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#25594B]"
          >
            확인
          </button>
        </form>
      )}

      {quickDemoOptions && quickDemoOptions.length > 0 && (
        <div className="rounded-xl border border-dashed border-[#E8A838]/60 bg-[#FFF9EC] p-3">
          <p className="mb-2 text-[11px] font-semibold text-[#8A5A00]">
            카메라 없이 바로 테스트하기 (데모 빠른 스캔)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickDemoOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onScan(opt.value)}
                className="rounded-lg border border-[#E8A838]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#2C2420] hover:bg-[#FEF1D6]"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
