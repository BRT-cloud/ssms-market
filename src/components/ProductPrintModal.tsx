import { Printer, X } from 'lucide-react';
import type { Product } from '../types';
import { formatCoins } from '../utils/format';
import { encodeProductQr } from '../utils/qr';
import { QrCodeDisplay } from './QrCodeDisplay';

interface ProductPrintModalProps {
  products: Product[];
  onClose: () => void;
}

export function ProductPrintModal({ products, onClose }: ProductPrintModalProps) {
  if (products.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-[#EDE6DB] px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-[#2C2420]">공예품 QR 가격표 인쇄</h3>
            <p className="text-xs text-[#786B62]">
              인쇄해서 공예품 옆에 붙여두면 선생님들이 폰으로 찍어 바로 코인 결제할 수 있어요.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D96B4F] px-4 py-2 text-sm font-bold text-white hover:bg-[#C0563B]"
            >
              <Printer className="h-4 w-4" />
              A4 인쇄하기
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#EDE6DB] p-2 text-[#786B62] hover:bg-[#FAF7F2]"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="print-area overflow-y-auto bg-[#FAF7F2] p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {products.map((product) => (
              <div
                key={product.productId}
                className="break-inside-avoid flex items-center justify-between gap-4 rounded-2xl border-2 border-[#D96B4F]/40 bg-white p-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <span className="inline-block rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#D96B4F]">
                    사.사 (사람을 사랑하자) · {product.category}
                  </span>
                  <h4 className="text-base font-extrabold text-[#2C2420]">{product.name}</h4>
                  <p className="text-xs font-medium text-[#786B62]">
                    만든 학생: {product.creatorName || '우리반'}
                  </p>
                  <div className="pt-1">
                    <span className="inline-flex items-center rounded-xl bg-[#FFF6E0] px-3 py-1 text-lg font-black text-[#B87400]">
                      {formatCoins(product.priceCoins)}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#786B62]">
                    사.사 앱 → [QR 결제]에서 스캔해 주세요
                  </p>
                </div>
                <QrCodeDisplay
                  value={encodeProductQr(product.productId)}
                  size={112}
                  downloadName={`QR_${product.name}`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
