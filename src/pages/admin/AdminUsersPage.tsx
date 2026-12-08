import { Coins, KeyRound, PlusCircle, Receipt, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { AdminUserRow, Order } from '../../types';
import { formatCoins, formatDateTime } from '../../utils/format';

export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [pageError, setPageError] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<AdminUserRow | null>(null);
  const [delta, setDelta] = useState(20);
  const [memo, setMemo] = useState('참여 보너스 지급');

  const [currentAdminPin, setCurrentAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setPageError('');
    try {
      const [u, o] = await Promise.all([api.listAdminUsers(), api.listAdminOrders()]);
      setUsers(u);
      setOrders(o);
    } catch (err) {
      setPageError(err instanceof Error ? err.message : '목록을 불러오지 못했습니다.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || delta === 0) return;
    setPageError('');
    try {
      await api.adjustUserCoins(adjustTarget.userId, delta, memo);
      setAdjustTarget(null);
      await load();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : '코인 조정에 실패했습니다.');
    }
  };

  const handleChangeAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    try {
      await api.changeAdminPin(currentAdminPin, newAdminPin);
      setPinMsg({ ok: true, text: '관리자 PIN 번호가 변경되었습니다.' });
      setCurrentAdminPin('');
      setNewAdminPin('');
    } catch (err) {
      setPinMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'PIN 변경에 실패했습니다.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {pageError && (
        <div className="rounded-2xl bg-[#FDECE8] px-4 py-3 text-xs font-semibold text-[#A93D23]">
          {pageError}
        </div>
      )}
      <div>
        <h1 className="text-xl font-extrabold text-[#2C2420]">선생님 명단 & 전체 주문 내역</h1>
        <p className="text-xs text-[#786B62]">
          선생님별 보유 코인을 수동으로 추가·차감하거나 공예품 결제 내역을 확인할 수 있습니다.
        </p>
      </div>

      {/* 선생님 명단 */}
      <section className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#2C2420]">
          <Users className="h-4 w-4 text-[#2F6F5E]" />
          가입된 선생님 ({users.length}명)
        </h2>

        {users.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#786B62]">아직 가입한 선생님이 없습니다.</p>
        ) : (
          <div className="divide-y divide-[#EDE6DB]">
            {users.map((u) => (
              <div
                key={u.userId}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div>
                  <p className="font-extrabold text-[#2C2420]">
                    {u.name} 선생님{' '}
                    <span className="font-normal text-[#786B62]">({u.department || '선생님'})</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#786B62]">
                    퀴즈 {u.quizCount}회 풀이 · 구매 {u.orderCount}건
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF6E0] px-2.5 py-1 font-extrabold text-[#9A6300]">
                    <Coins className="h-3.5 w-3.5 text-[#E8A838]" />
                    {formatCoins(u.coins)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustTarget(u);
                      setDelta(20);
                      setMemo('특별 보너스 지급');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#EDE6DB] px-2.5 py-1.5 text-[11px] font-bold text-[#2F6F5E] hover:bg-[#FAF7F2]"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    코인 조정
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 전체 주문 내역 */}
      <section className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#2C2420]">
          <Receipt className="h-4 w-4 text-[#D96B4F]" />
          전체 공예품 구매 내역 ({orders.length}건)
        </h2>

        {orders.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#786B62]">아직 구매 내역이 없습니다.</p>
        ) : (
          <div className="divide-y divide-[#EDE6DB]">
            {orders.map((ord) => (
              <div key={ord.orderId} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-bold text-[#2C2420]">
                    {ord.userName} 선생님 · {ord.productName} ({ord.quantity}개)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#786B62]">
                    {formatDateTime(ord.createdAt)} ·{' '}
                    <span className="font-semibold">
                      {ord.paymentMethod === 'POS_QR' ? '교실 POS' : '상품 QR'}
                    </span>
                  </p>
                </div>
                <span className="font-extrabold text-[#D96B4F]">
                  {formatCoins(ord.totalCoins)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 관리자 PIN 변경 */}
      <section className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#2C2420]">
          <KeyRound className="h-4 w-4 text-[#2F6F5E]" />
          담당 교사(관리자) PIN 변경
        </h2>
        <form onSubmit={handleChangeAdminPin} className="flex flex-wrap gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={currentAdminPin}
            onChange={(e) => setCurrentAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="현재 관리자 PIN (초기 0000)"
            className="w-44 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={newAdminPin}
            onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="새 관리자 PIN 4자리"
            className="w-40 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#2C2420] px-4 py-2 text-xs font-bold text-white"
          >
            변경하기
          </button>
        </form>
        {pinMsg && (
          <p
            className={`mt-2 inline-block rounded-xl px-3 py-1.5 text-xs ${
              pinMsg.ok ? 'bg-[#E6F4EF] text-[#1F5647]' : 'bg-[#FDECE8] text-[#A93D23]'
            }`}
          >
            {pinMsg.text}
          </p>
        )}
      </section>

      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAdjust}
            className="w-full max-w-xs space-y-3 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-[#2C2420]">
              {adjustTarget.name} 선생님 코인 조정
            </h3>
            <p className="text-xs text-[#786B62]">
              현재 보유: <b>{formatCoins(adjustTarget.coins)}</b>
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold">
                변경할 코인 (차감 시 음수 입력, 예: -10)
              </label>
              <input
                type="number"
                value={delta}
                onChange={(e) => setDelta(Number(e.target.value))}
                className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">사유 메모</label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="flex-1 rounded-xl border border-[#EDE6DB] py-2.5 text-xs font-bold text-[#786B62]"
              >
                취소
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[#2F6F5E] py-2.5 text-xs font-bold text-white"
              >
                적용하기
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
