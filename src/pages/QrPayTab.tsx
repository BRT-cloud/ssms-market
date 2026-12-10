import {
  AlertCircle,
  CalendarClock,
  Camera,
  CheckCircle2,
  Coins,
  Loader2,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { QrCodeDisplay } from '../components/QrCodeDisplay';
import { QrScanner } from '../components/QrScanner';
import { ReceiptModal } from '../components/ReceiptModal';
import type { PayTokenInfo, PaymentReceipt, Product, User } from '../types';
import { formatCoins, formatCountdown } from '../utils/format';
import { getProductImageSrc } from '../utils/image';
import { encodePayTokenQr, parseQrPayload } from '../utils/qr';
import {
  getDaysUntilMarketOpen,
  isMarketOpenToday,
  MARKET_OPEN_LABEL,
} from '../utils/marketSchedule';

interface QrPayTabProps {
  user: User;
  products: Product[];
  onRefreshData: () => Promise<void>;
  onCoinsChanged: (newBalance: number) => void;
}

export function QrPayTab({
  user,
  products,
  onRefreshData,
  onCoinsChanged,
}: QrPayTabProps) {
  const [subTab, setSubTab] = useState<'scan_product' | 'my_pay_qr'>('scan_product');

  // 상품 QR 스캔 상태
  const [scannedProduct, setScannedProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [scanError, setScanError] = useState('');
  const [paying, setPaying] = useState(false);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);

  // 내 결제 QR 상태
  const [payTokenInfo, setPayTokenInfo] = useState<PayTokenInfo | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState('');

  const marketOpen = isMarketOpenToday();
  const daysLeft = getDaysUntilMarketOpen();

  const issuePayToken = async () => {
    setTokenLoading(true);
    setTokenError('');
    try {
      const info = await api.createPayToken();
      setPayTokenInfo(info);
      const diff = Math.max(0, Math.floor((new Date(info.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : '결제 QR 생성에 실패했습니다.');
    } finally {
      setTokenLoading(false);
    }
  };

  useEffect(() => {
    if (marketOpen && subTab === 'my_pay_qr' && !payTokenInfo && !tokenLoading && !tokenError) {
      void issuePayToken();
    }
  }, [marketOpen, subTab, payTokenInfo, tokenLoading, tokenError]);

  useEffect(() => {
    if (!payTokenInfo) return;
    const timer = window.setInterval(() => {
      const left = Math.max(
        0,
        Math.floor((new Date(payTokenInfo.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(left);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [payTokenInfo]);

  const handleProductQrScan = async (rawText: string) => {
    setScanError('');
    const parsed = parseQrPayload(rawText);
    if (parsed.type !== 'product') {
      setScanError('공예품 QR 코드가 아닙니다. 공예품 옆에 붙은 QR을 스캔해 주세요.');
      return;
    }
    let found = products.find((p) => p.productId === parsed.productId);
    // 로그인 이후 새로 등록된 공예품일 수 있으므로 미발견 시 서버에서 1회 재조회
    if (!found) {
      try {
        const latest = await api.listProducts();
        found = latest.find((p) => p.productId === parsed.productId);
      } catch {
        // ignore
      }
    }
    if (!found) {
      setScanError('등록되지 않은 공예품 코드입니다.');
      return;
    }
    if (!found.isActive || found.stock <= 0) {
      setScanError(`${found.name}은(는) 현재 품절되었거나 판매 중지 상태입니다.`);
      return;
    }
    setScannedProduct(found);
    setQuantity(1);
  };

  const handleConfirmProductPay = async () => {
    if (!scannedProduct) return;
    setScanError('');
    setPaying(true);
    try {
      const res = await api.payByProductQr(scannedProduct.productId, quantity);
      onCoinsChanged(res.newBalance);
      setReceipt(res);
      setScannedProduct(null);
      await onRefreshData();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : '결제에 실패했습니다.');
    } finally {
      setPaying(false);
    }
  };

  const totalNeed = scannedProduct ? scannedProduct.priceCoins * quantity : 0;
  const enoughCoins = user.coins >= totalNeed;

  if (!marketOpen) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF4F1] text-[#D96B4F]">
            <CalendarClock className="h-7 w-7" />
          </div>
          <span className="mt-4 inline-flex items-center gap-1 rounded-full bg-[#FFF6E0] px-3 py-1 text-xs font-extrabold text-[#9A6300]">
            {daysLeft > 0 ? `현장 마켓 오픈까지 D-${daysLeft}` : '현장 마켓 운영 기간 안내'}
          </span>
          <h2 className="mt-2.5 text-lg font-extrabold text-[#2C2420]">
            공예품 구매는 {MARKET_OPEN_LABEL}
            <br />
            현장 QR 결제로만 열려요!
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#786B62]">
            앱 내 온라인 구매는 지원하지 않으며, <b>{MARKET_OPEN_LABEL} 당일 교실 현장</b>에서
            공예품 QR을 카메라로 스캔하거나 교실 포스기에서 결제하실 수 있습니다.
          </p>

          <div className="mt-5 rounded-2xl bg-[#FAF7F2] p-4">
            <p className="text-xs font-semibold text-[#786B62]">현재 모아둔 내 코인</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xl font-black text-[#9A6300]">
              <Coins className="h-5 w-5 text-[#E8A838]" />
              {formatCoins(user.coins)}
            </p>
            <p className="mt-1 text-xs text-[#2F6F5E] font-semibold">
              {daysLeft > 0
                ? '지금은 매일 3문제 퀴즈로 코인을 미리 모아두세요!'
                : '참여해 주셔서 감사합니다.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-2xl border border-[#EDE6DB] bg-white p-1">
        <button
          type="button"
          onClick={() => setSubTab('scan_product')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            subTab === 'scan_product' ? 'bg-[#D96B4F] text-white' : 'text-[#786B62]'
          }`}
        >
          <Camera className="h-4 w-4" />
          상품 QR 찍기
        </button>
        <button
          type="button"
          onClick={() => setSubTab('my_pay_qr')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            subTab === 'my_pay_qr' ? 'bg-[#2F6F5E] text-white' : 'text-[#786B62]'
          }`}
        >
          <QrCode className="h-4 w-4" />
          내 결제 QR 띄우기
        </button>
      </div>

      {subTab === 'scan_product' ? (
        <div className="space-y-4">
          {scannedProduct ? (
            <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-sm">
              <div className="flex items-start gap-3.5">
                <img
                  src={getProductImageSrc(
                    scannedProduct.productId,
                    scannedProduct.imageUrl,
                    scannedProduct.category
                  )}
                  alt={scannedProduct.name}
                  className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <span className="rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-[10px] font-bold text-[#D96B4F]">
                    {scannedProduct.category}
                  </span>
                  <h3 className="mt-1 text-base font-extrabold text-[#2C2420]">
                    {scannedProduct.name}
                  </h3>
                  <p className="text-xs text-[#786B62]">
                    {scannedProduct.creatorName || '우리반'} · 남은 재고 {scannedProduct.stock}개
                  </p>
                  <p className="mt-1 text-sm font-black text-[#D96B4F]">
                    개당 {formatCoins(scannedProduct.priceCoins)}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#FAF7F2] px-4 py-3">
                <span className="text-xs font-bold text-[#2C2420]">구매 수량</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#EDE6DB] bg-white text-[#2C2420]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-6 text-center text-sm font-extrabold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(scannedProduct.stock, q + 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#EDE6DB] bg-white text-[#2C2420]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 rounded-2xl border border-[#EDE6DB] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#786B62]">내 보유 코인</span>
                  <span className="font-bold text-[#2C2420]">{formatCoins(user.coins)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#786B62]">결제할 코인</span>
                  <span className="font-extrabold text-[#D96B4F]">-{formatCoins(totalNeed)}</span>
                </div>
                <div className="flex justify-between border-t border-[#EDE6DB] pt-1.5">
                  <span className="font-bold text-[#2C2420]">결제 후 잔액</span>
                  <span
                    className={`font-extrabold ${
                      enoughCoins ? 'text-[#2F6F5E]' : 'text-[#A93D23]'
                    }`}
                  >
                    {enoughCoins
                      ? formatCoins(user.coins - totalNeed)
                      : `코인 ${formatCoins(totalNeed - user.coins)} 부족`}
                  </span>
                </div>
              </div>

              {scanError && (
                <p className="mt-3 rounded-xl bg-[#FDECE8] px-3 py-2 text-xs text-[#A93D23]">
                  {scanError}
                </p>
              )}

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScannedProduct(null);
                    setScanError('');
                  }}
                  className="flex-1 rounded-2xl border border-[#EDE6DB] py-3 text-xs font-bold text-[#786B62]"
                >
                  다시 스캔
                </button>
                <button
                  type="button"
                  disabled={!enoughCoins || paying}
                  onClick={() => void handleConfirmProductPay()}
                  className="flex flex-[2] items-center justify-center gap-1.5 rounded-2xl bg-[#D96B4F] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#C0563B] disabled:opacity-40"
                >
                  {paying ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShoppingBag className="h-4 w-4" />
                  )}
                  {formatCoins(totalNeed)} 결제하기
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-2xs">
              <QrScanner
                onScan={(text) => void handleProductQrScan(text)}
                title="현장 공예품 QR 코드 스캔"
                helperText="교실 공예품 옆에 붙어 있는 가격표 QR을 카메라로 직접 비춰 주세요. (현장 카메라 스캔 전용)"
                allowManualInput={false}
              />

              {scanError && (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FDECE8] p-3 text-xs font-medium text-[#A93D23]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{scanError}</span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-6 text-center shadow-sm">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EF] px-3 py-1 text-[11px] font-bold text-[#2F6F5E]">
            교실 포스기(담당 교사) 스캔용
          </span>
          <h3 className="mt-2 text-lg font-extrabold text-[#2C2420]">
            {user.name} 선생님 결제 QR
          </h3>
          <p className="mt-1 text-xs text-[#786B62]">
            우리반 교실 태블릿/폰 포스기 카메라에 아래 QR을 보여주세요
          </p>

          <div className="mt-5 flex justify-center">
            {tokenLoading ? (
              <div className="flex h-[224px] w-[224px] items-center justify-center rounded-2xl border border-[#EDE6DB] bg-[#FAF7F2]">
                <Loader2 className="h-8 w-8 animate-spin text-[#2F6F5E]" />
              </div>
            ) : payTokenInfo && secondsLeft > 0 ? (
              <QrCodeDisplay
                value={encodePayTokenQr(payTokenInfo.payToken)}
                size={200}
                label={`토큰 코드: ${payTokenInfo.payToken}`}
              />
            ) : (
              <div className="flex h-[224px] w-[224px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#EDE6DB] bg-[#FAF7F2] p-4">
                <p className="text-xs font-bold text-[#786B62]">
                  {tokenError || '결제 QR 유효시간이 만료되었습니다.'}
                </p>
                <button
                  type="button"
                  onClick={() => void issuePayToken()}
                  className="rounded-xl bg-[#2F6F5E] px-4 py-2 text-xs font-bold text-white"
                >
                  새 QR 발급받기
                </button>
              </div>
            )}
          </div>

          {payTokenInfo && secondsLeft > 0 && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#FAF7F2] px-4 py-1.5 text-xs font-bold text-[#2C2420]">
              <span>남은 유효시간</span>
              <span className="font-mono text-sm text-[#D96B4F]">
                {formatCountdown(secondsLeft)}
              </span>
            </div>
          )}

          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs font-bold text-[#9A6300]">
            <Coins className="h-4 w-4 text-[#E8A838]" />
            <span>현재 사용 가능 코인: {formatCoins(user.coins)}</span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void issuePayToken()}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#EDE6DB] py-3 text-xs font-bold text-[#2C2420] hover:bg-[#FAF7F2]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              QR 새로고침
            </button>
            <button
              type="button"
              onClick={() => void onRefreshData()}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#2F6F5E] py-3 text-xs font-bold text-white hover:bg-[#235447]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              결제 완료 확인
            </button>
          </div>
        </div>
      )}

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
