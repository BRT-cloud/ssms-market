import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Loader2,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { getConnectionConfig } from '../../api/config';
import { getDemoPayTokenForPos } from '../../api/localMockApi';
import { QrScanner } from '../../components/QrScanner';
import { ReceiptModal } from '../../components/ReceiptModal';
import type { PaymentReceipt, PosTokenLookup, Product } from '../../types';
import { formatCoins } from '../../utils/format';
import { getProductImageSrc } from '../../utils/image';
import { encodePayTokenQr, parseQrPayload } from '../../utils/qr';
import { isMarketOpenToday, MARKET_OPEN_LABEL } from '../../utils/marketSchedule';

export function AdminPosPage() {
  const isDemo = getConnectionConfig().mode === 'demo';
  const marketOpen = isMarketOpenToday();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [scannedTeacher, setScannedTeacher] = useState<PosTokenLookup | null>(null);
  const [error, setError] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [charging, setCharging] = useState(false);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);

  const loadProducts = async () => {
    try {
      const list = await api.listProducts();
      setProducts(list.filter((p) => p.isActive && p.stock > 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : '공예품 목록을 불러오지 못했습니다.');
    }
  };

  useEffect(() => {
    void loadProducts();
  }, []);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const current = prev[product.productId] || 0;
      if (current >= product.stock) return prev;
      return { ...prev, [product.productId]: current + 1 };
    });
  };

  const setQty = (product: Product, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[product.productId];
        return copy;
      }
      return { ...prev, [product.productId]: Math.min(product.stock, nextQty) };
    });
  };

  const cartItems = Object.entries(cart)
    .map(([productId, quantity]) => {
      const product = products.find((p) => p.productId === productId);
      return product ? { product, quantity } : null;
    })
    .filter((x): x is { product: Product; quantity: number } => x !== null);

  const totalCoins = cartItems.reduce(
    (sum, item) => sum + item.product.priceCoins * item.quantity,
    0
  );

  const handleScanTeacherQr = async (rawText: string) => {
    if (lookingUp) return;
    setError('');
    const parsed = parseQrPayload(rawText);
    if (parsed.type !== 'pay') {
      setError('선생님 결제 QR 코드가 아닙니다. 선생님 앱의 [내 결제 QR]을 스캔해 주세요.');
      return;
    }

    setLookingUp(true);
    try {
      const info = await api.lookupPayToken(parsed.payToken);
      setScannedTeacher(info);
    } catch (err) {
      setError(err instanceof Error ? err.message : '결제 QR 확인에 실패했습니다.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleApprovePayment = async () => {
    if (!scannedTeacher || cartItems.length === 0) return;
    setError('');
    setCharging(true);
    try {
      const res = await api.payByPosQr(
        scannedTeacher.payToken,
        cartItems.map((c) => ({ productId: c.product.productId, quantity: c.quantity }))
      );
      setReceipt(res);
      setCart({});
      setScannedTeacher(null);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : '결제 처리에 실패했습니다.');
    } finally {
      setCharging(false);
    }
  };

  const enoughBalance = scannedTeacher ? scannedTeacher.teacher.coins >= totalCoins : false;

  const handleDemoQuickScan = () => {
    const token = getDemoPayTokenForPos();
    if (token) {
      void handleScanTeacherQr(encodePayTokenQr(token));
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#2C2420]">교실 POS (선생님 QR 스캔 결제)</h1>
        <p className="text-xs text-[#786B62]">
          1) 왼쪽에서 공예품을 담고 → 2) 오른쪽에서 선생님 앱의 [내 결제 QR]을 스캔하여 바로 결제하세요.
        </p>
      </div>

      {!marketOpen && (
        <div className="rounded-2xl border border-[#E8A838]/50 bg-[#FFF8E6] px-4 py-3 text-xs font-bold text-[#8A5A00]">
          현장 마켓 결제는 {MARKET_OPEN_LABEL} 당일에만 활성화됩니다. (현재는 사전 점검 화면이며 결제가 제한됩니다.)
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 왼쪽: 공예품 선택 및 장바구니 */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
            <h2 className="mb-3 text-sm font-extrabold text-[#2C2420]">판매 중인 공예품</h2>
            {products.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#786B62]">
                재고가 있는 공예품이 없습니다.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {products.map((p) => {
                  const qty = cart[p.productId] || 0;
                  return (
                    <button
                      key={p.productId}
                      type="button"
                      onClick={() => addToCart(p)}
                      className={`relative overflow-hidden rounded-2xl border p-2.5 text-left transition ${
                        qty > 0
                          ? 'border-[#D96B4F] bg-[#FFF4F1]'
                          : 'border-[#EDE6DB] bg-[#FAF7F2]/50 hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <img
                        src={getProductImageSrc(p.productId, p.imageUrl, p.category)}
                        alt={p.name}
                        className="h-20 w-full rounded-xl object-cover"
                      />
                      <p className="mt-2 truncate text-xs font-bold text-[#2C2420]">{p.name}</p>
                      <div className="mt-1 flex items-center justify-between text-[11px]">
                        <span className="font-extrabold text-[#D96B4F]">
                          {formatCoins(p.priceCoins)}
                        </span>
                        <span className="text-[#786B62]">재고 {p.stock}</span>
                      </div>
                      {qty > 0 && (
                        <span className="absolute top-2 right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#D96B4F] px-1.5 text-xs font-extrabold text-white">
                          {qty}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#2C2420]">
                <ShoppingCart className="h-4 w-4 text-[#D96B4F]" />
                담긴 공예품 ({cartItems.reduce((s, i) => s + i.quantity, 0)}개)
              </h2>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart({})}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#786B62] hover:text-[#A93D23]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  비우기
                </button>
              )}
            </div>

            {cartItems.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#786B62]">
                위에서 공예품을 클릭해 장바구니에 담아주세요.
              </p>
            ) : (
              <div className="space-y-2">
                {cartItems.map(({ product, quantity }) => (
                  <div
                    key={product.productId}
                    className="flex items-center justify-between rounded-2xl bg-[#FAF7F2] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#2C2420]">{product.name}</p>
                      <p className="text-[11px] text-[#786B62]">
                        {formatCoins(product.priceCoins)} × {quantity} ={' '}
                        <b className="text-[#D96B4F]">
                          {formatCoins(product.priceCoins * quantity)}
                        </b>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQty(product, quantity - 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EDE6DB] bg-white"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center font-bold">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQty(product, quantity + 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EDE6DB] bg-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-[#EDE6DB] pt-3">
                  <span className="text-sm font-bold text-[#2C2420]">총 결제 금액</span>
                  <span className="text-xl font-black text-[#D96B4F]">
                    {formatCoins(totalCoins)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 오른쪽: 선생님 QR 스캔 및 결제 승인 */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
            {scannedTeacher ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-2xl bg-[#E6F4EF] p-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2F6F5E] text-white">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#2F6F5E]">결제 QR 인식 완료</p>
                    <p className="text-base font-extrabold text-[#2C2420]">
                      {scannedTeacher.teacher.name} 선생님
                    </p>
                    <p className="text-[11px] text-[#786B62]">
                      {scannedTeacher.teacher.department || '선생님'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-[#EDE6DB] p-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#786B62]">선생님 보유 코인</span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#9A6300]">
                      <Coins className="h-3.5 w-3.5 text-[#E8A838]" />
                      {formatCoins(scannedTeacher.teacher.coins)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#786B62]">결제 예정 코인</span>
                    <span className="font-extrabold text-[#D96B4F]">
                      -{formatCoins(totalCoins)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#EDE6DB] pt-2">
                    <span className="font-bold text-[#2C2420]">결제 후 예상 잔액</span>
                    <span
                      className={`font-black ${
                        enoughBalance ? 'text-[#2F6F5E]' : 'text-[#A93D23]'
                      }`}
                    >
                      {enoughBalance
                        ? formatCoins(scannedTeacher.teacher.coins - totalCoins)
                        : '코인 잔액 부족'}
                    </span>
                  </div>
                </div>

                {error && (
                  <p className="rounded-xl bg-[#FDECE8] p-3 text-xs text-[#A93D23]">{error}</p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setScannedTeacher(null);
                      setError('');
                    }}
                    className="flex-1 rounded-2xl border border-[#EDE6DB] py-3 text-xs font-bold text-[#786B62]"
                  >
                    다시 스캔
                  </button>
                  <button
                    type="button"
                    disabled={!marketOpen || cartItems.length === 0 || !enoughBalance || charging}
                    onClick={() => void handleApprovePayment()}
                    className="flex flex-[2] items-center justify-center gap-1.5 rounded-2xl bg-[#2F6F5E] py-3 text-sm font-bold text-white hover:bg-[#235447] disabled:opacity-40"
                  >
                    {charging ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    결제 승인하기
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <QrScanner
                  onScan={(text) => void handleScanTeacherQr(text)}
                  title="선생님 결제 QR 스캔"
                  helperText="선생님 폰 화면의 [내 결제 QR]을 카메라에 비춰 주세요."
                  allowManualInput
                  manualPlaceholder="예: CRAFTPAY:PAY:PTK_..."
                />
                {lookingUp && (
                  <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#2F6F5E]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    선생님 코인 잔액 조회 중...
                  </p>
                )}
                {isDemo && (
                  <button
                    type="button"
                    onClick={handleDemoQuickScan}
                    className="w-full rounded-xl border border-dashed border-[#E8A838] bg-[#FFF9EC] py-2.5 text-xs font-bold text-[#8A5A00] hover:bg-[#FFF1D2]"
                  >
                    [데모 체험] 김민수 선생님 결제 QR 즉시 스캔하기
                  </button>
                )}
                {error && (
                  <div className="flex items-start gap-2 rounded-xl bg-[#FDECE8] p-3 text-xs text-[#A93D23]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
