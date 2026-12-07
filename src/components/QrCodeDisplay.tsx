import { Download } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QrCodeDisplayProps {
  value: string;
  size?: number;
  label?: string;
  downloadName?: string;
  className?: string;
}

export function QrCodeDisplay({
  value,
  size = 200,
  label,
  downloadName,
  className = '',
}: QrCodeDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: '#2C2420',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <div
        className="rounded-2xl border border-[#EDE6DB] bg-white p-3 shadow-sm"
        style={{ width: size + 24, height: size + 24 }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={label || 'QR 코드'}
            className="h-full w-full rounded-lg object-contain"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-[#786B62]">
            QR 생성 중...
          </div>
        )}
      </div>
      {label && <p className="text-xs font-medium text-[#786B62]">{label}</p>}
      {downloadName && dataUrl && (
        <a
          href={dataUrl}
          download={`${downloadName}.png`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#2C2420] hover:bg-[#FAF7F2]"
        >
          <Download className="h-3.5 w-3.5" />
          QR 이미지 저장
        </a>
      )}
    </div>
  );
}
