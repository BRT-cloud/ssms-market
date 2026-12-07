import { CheckCircle2, Coins, Sparkles, X } from 'lucide-react';
import type { PaymentReceipt } from '../types';
import { formatCoins, formatFullDateTime } from '../utils/format';

interface ReceiptModalProps {
  receipt: PaymentReceipt | null;
  onClose: () => void;
}

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  if (!receipt) return null;

  const firstOrder = receipt.orders[0];
  const methodLabel =
    firstOrder?.paymentMethod === 'POS_QR' ? '교실 POS 스캔 결제' : '상품 QR 직접 결제';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white shadow-2xl">
        <div className="relative bg-gradient-to-br from-[#2F6F5E] to-[#235447] px-6 pt-7 pb-6 text-center text-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/20">
            <CheckCircle2 className="h-9 w-9 text-[#FFE39A]" />
          </div>
          <p className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-medium">
            <Sparkles className="h-3 w-3" />
            {methodLabel}
          </p>
          <h3 className="mt-2 text-xl font-bold">결제가 완료되었습니다!</h3>
          <p className="mt-1 text-xs text-white/80">
            우리반 학생들에게 큰 응원이 되었어요
          </p>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-2xl bg-[#FAF7F2] p-4">
            <div className="flex items-center justify-between border-b border-[#EDE6DB] pb-2.5 text-xs">
              <span className="text-[#786B62]">구매 선생님</span>
              <span className="font-bold text-[#2C2420]">{receipt.buyerName} 선생님</span>
            </div>
            <div className="mt-2.5 space-y-2">
              {receipt.orders.map((ord) => (
                <div key={ord.orderId} className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#2C2420]">{ord.productName}</p>
                    <p className="text-[11px] text-[#786B62]">수량 {ord.quantity}개</p>
                  </div>
                  <span className="font-bold text-[#D96B4F]">{formatCoins(ord.totalCoins)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#786B62]">총 사용 코인</span>
              <span className="text-base font-extrabold text-[#D96B4F]">
                -{formatCoins(receipt.totalCoins)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#786B62]">결제 후 남은 코인</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#2F6F5E]">
                <Coins className="h-3.5 w-3.5 text-[#E8A838]" />
                {formatCoins(receipt.newBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#786B62]">결제 일시</span>
              <span className="text-[#2C2420]">{formatFullDateTime(firstOrder?.createdAt)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#786B62]">주문 번호</span>
              <span className="font-mono text-[11px] text-[#786B62]">{firstOrder?.orderId}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-2xl bg-[#D96B4F] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#C0563B]"
          >
            확인 완료
          </button>
        </div>
      </div>
    </div>
  );
}
