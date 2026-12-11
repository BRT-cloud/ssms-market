import {
  BookOpenCheck,
  Coins,
  Package,
  Printer,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { AdminDashboardData } from '../../types';
import { formatCoins, formatDateTime } from '../../utils/format';
import type { AdminTabId } from './AdminLayout';

interface AdminDashboardProps {
  onNavigate: (tab: AdminTabId) => void;
  onOpenPrintAll: () => void;
}

export function AdminDashboard({ onNavigate, onOpenPrintAll }: AdminDashboardProps) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '대시보드 데이터를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl bg-[#FDECE8] px-4 py-3 text-xs font-semibold text-[#A93D23]">
          {error}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#2C2420]">사.사 (사람을 사랑하자) 운영 현황</h1>
          <p className="text-xs text-[#786B62]">
            선생님 참여 현황과 공예품 판매 통계를 한눈에 확인하세요
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-white px-3.5 py-2 text-xs font-bold text-[#2C2420] hover:bg-[#FAF7F2]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
          <button
            type="button"
            onClick={onOpenPrintAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D96B4F]/40 bg-white px-3.5 py-2 text-xs font-bold text-[#D96B4F] hover:bg-[#FFF4F1]"
          >
            <Printer className="h-3.5 w-3.5" />
            QR 가격표 인쇄
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D96B4F] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#C0563B]"
          >
            <ScanLine className="h-3.5 w-3.5" />
            교실 POS 열기
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#786B62]">
            <span>참여 선생님</span>
            <Users className="h-4 w-4 text-[#2F6F5E]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#2C2420]">
            {data ? `${data.teacherCount}명` : '-'}
          </p>
        </div>

        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#786B62]">
            <span>오늘 퀴즈 참여</span>
            <BookOpenCheck className="h-4 w-4 text-[#D96B4F]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#2C2420]">
            {data ? `${data.todayQuizParticipants}명` : '-'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#786B62]">
            정답률 {data ? `${data.todayCorrectRate}%` : '-'}
          </p>
        </div>

        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#786B62]">
            <span>선생님 보유 코인</span>
            <Coins className="h-4 w-4 text-[#E8A838]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#9A6300]">
            {data ? formatCoins(data.totalCirculatingCoins) : '-'}
          </p>
        </div>

        <div className="rounded-3xl border border-[#EDE6DB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#786B62]">
            <span>총 공예품 판매</span>
            <ShoppingBag className="h-4 w-4 text-[#D96B4F]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#2C2420]">
            {data ? `${data.totalOrders}건` : '-'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#786B62]">
            판매 가능 {data ? `${data.activeProductCount}종` : '-'}
          </p>
        </div>
      </div>

      <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#2C2420]">
            <Package className="h-4 w-4 text-[#D96B4F]" />
            최근 공예품 결제 내역
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('users')}
            className="text-xs font-bold text-[#2F6F5E] hover:underline"
          >
            전체 내역 →
          </button>
        </div>

        {!data || data.recentOrders.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#786B62]">
            아직 결제 완료된 주문이 없습니다.
          </p>
        ) : (
          <div className="divide-y divide-[#EDE6DB]">
            {data.recentOrders.map((ord) => (
              <div key={ord.orderId} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-bold text-[#2C2420]">
                    {ord.userName} 선생님 · {ord.productName} ({ord.quantity}개)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#786B62]">
                    {formatDateTime(ord.createdAt)} ·{' '}
                    {ord.paymentMethod === 'POS_QR' ? '교실 POS 스캔' : '상품 QR 결제'}
                  </p>
                </div>
                <span className="font-extrabold text-[#D96B4F]">
                  {formatCoins(ord.totalCoins)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
