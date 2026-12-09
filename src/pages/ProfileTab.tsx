import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Cloud,
  Coins,
  KeyRound,
  LogOut,
  Receipt,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { isConnectionSettingsAllowed } from '../api/config';
import { InstallAppButton } from '../components/InstallAppBanner';
import { ReceiptModal } from '../components/ReceiptModal';
import type { CoinLedgerEntry, Order, PaymentReceipt, User } from '../types';
import { formatCoins, formatDateTime } from '../utils/format';

interface ProfileTabProps {
  user: User;
  onLogout: () => void;
  onOpenSettings: () => void;
}

export function ProfileTab({ user, onLogout, onOpenSettings }: ProfileTabProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ledger, setLedger] = useState<CoinLedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'orders' | 'ledger'>('orders');
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);

  const [showPinForm, setShowPinForm] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getUserHistory()
      .then((res) => {
        setOrders(res.orders);
        setLedger(res.ledger);
      })
      .catch(() => {
        // ignore transient errors
      })
      .finally(() => setLoading(false));
  }, [user.coins]);

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    try {
      await api.changePin(currentPin, newPin);
      setPinMsg({ ok: true, text: 'PIN 번호가 안전하게 변경되었습니다.' });
      setCurrentPin('');
      setNewPin('');
      setShowPinForm(false);
    } catch (err) {
      setPinMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'PIN 변경에 실패했습니다.',
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* 프로필 카드 */}
      <section className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAF7F2] text-[#D96B4F]">
              <UserIcon className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#2C2420]">{user.name} 선생님</h2>
              <p className="text-xs text-[#786B62]">{user.department || '선생님'}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[#786B62]">보유 코인</p>
            <p className="flex items-center justify-end gap-1 text-lg font-black text-[#9A6300]">
              <Coins className="h-4 w-4 text-[#E8A838]" />
              {formatCoins(user.coins)}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EDE6DB] pt-3">
          <button
            type="button"
            onClick={() => setShowPinForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs font-semibold text-[#2C2420] hover:bg-[#FAF7F2]"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#786B62]" />
            PIN 변경
          </button>
          {isConnectionSettingsAllowed() && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs font-semibold text-[#2C2420] hover:bg-[#FAF7F2]"
            >
              <Cloud className="h-3.5 w-3.5 text-[#2F6F5E]" />
              연동 설정
            </button>
          )}
          <InstallAppButton variant="pill" />
          <a
            href="/guide.html"
            className="inline-flex items-center gap-1 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs font-semibold text-[#2F6F5E] hover:bg-[#E6F4EF]/40"
          >
            <BookOpen className="h-3.5 w-3.5" />
            사용 안내
          </a>
          <button
            type="button"
            onClick={onLogout}
            className="ml-auto inline-flex items-center gap-1 rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#A93D23] hover:bg-[#FDECE8]"
          >
            <LogOut className="h-3.5 w-3.5" />
            로그아웃
          </button>
        </div>

        {showPinForm && (
          <form onSubmit={handlePinChange} className="mt-3 space-y-2 rounded-2xl bg-[#FAF7F2] p-3.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="현재 PIN 4자리"
                className="rounded-xl border border-[#EDE6DB] bg-white px-3 py-2 text-xs outline-none"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="새 PIN 4자리"
                className="rounded-xl border border-[#EDE6DB] bg-white px-3 py-2 text-xs outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#2C2420] py-2 text-xs font-bold text-white"
            >
              PIN 번호 저장
            </button>
          </form>
        )}

        {pinMsg && (
          <p
            className={`mt-2 rounded-xl px-3 py-2 text-xs ${
              pinMsg.ok ? 'bg-[#E6F4EF] text-[#1F5647]' : 'bg-[#FDECE8] text-[#A93D23]'
            }`}
          >
            {pinMsg.text}
          </p>
        )}
      </section>

      {/* 내역 탭 */}
      <div className="grid grid-cols-2 rounded-2xl border border-[#EDE6DB] bg-white p-1">
        <button
          type="button"
          onClick={() => setSubTab('orders')}
          className={`rounded-xl py-2 text-xs font-bold ${
            subTab === 'orders' ? 'bg-[#2C2420] text-white' : 'text-[#786B62]'
          }`}
        >
          공예품 구매 내역 ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ledger')}
          className={`rounded-xl py-2 text-xs font-bold ${
            subTab === 'ledger' ? 'bg-[#2C2420] text-white' : 'text-[#786B62]'
          }`}
        >
          코인 적립/사용 ({ledger.length})
        </button>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-8 text-center text-xs text-[#786B62]">
          내역을 불러오는 중...
        </div>
      ) : subTab === 'orders' ? (
        orders.length === 0 ? (
          <div className="rounded-3xl border border-[#EDE6DB] bg-white p-8 text-center text-xs text-[#786B62]">
            아직 구매한 공예품이 없습니다.
          </div>
        ) : (
          <div className="space-y-2.5">
            {orders.map((ord) => (
              <button
                key={ord.orderId}
                type="button"
                onClick={() =>
                  setReceipt({
                    orders: [ord],
                    totalCoins: ord.totalCoins,
                    newBalance: user.coins,
                    buyerName: ord.userName || user.name,
                  })
                }
                className="flex w-full items-center justify-between rounded-2xl border border-[#EDE6DB] bg-white p-4 text-left hover:bg-[#FAF7F2]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F4EF] text-[#2F6F5E]">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#2C2420]">
                      {ord.productName} ({ord.quantity}개)
                    </p>
                    <p className="text-[11px] text-[#786B62]">
                      {formatDateTime(ord.createdAt)} ·{' '}
                      {ord.paymentMethod === 'POS_QR' ? '교실 POS' : '상품 QR'}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-extrabold text-[#D96B4F]">
                  -{formatCoins(ord.totalCoins)}
                </span>
              </button>
            ))}
          </div>
        )
      ) : ledger.length === 0 ? (
        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-8 text-center text-xs text-[#786B62]">
          코인 변동 내역이 없습니다.
        </div>
      ) : (
        <div className="space-y-2">
          {ledger.map((item) => {
            const plus = item.delta > 0;
            return (
              <div
                key={item.ledgerId}
                className="flex items-center justify-between rounded-2xl border border-[#EDE6DB] bg-white px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      plus ? 'bg-[#E6F4EF] text-[#2F6F5E]' : 'bg-[#FDECE8] text-[#D96B4F]'
                    }`}
                  >
                    {plus ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#2C2420]">{item.memo}</p>
                    <p className="text-[10px] text-[#786B62]">
                      {formatDateTime(item.createdAt)} · 잔액 {formatCoins(item.balanceAfter)}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-sm font-extrabold ${
                    plus ? 'text-[#2F6F5E]' : 'text-[#D96B4F]'
                  }`}
                >
                  {plus ? `+${formatCoins(item.delta)}` : formatCoins(item.delta)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
