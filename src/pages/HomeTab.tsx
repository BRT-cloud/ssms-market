import { ArrowRight, BookOpenCheck, Coins, Gift, QrCode, ShoppingBag, Sparkles } from 'lucide-react';
import { InstallAppBanner } from '../components/InstallAppBanner';
import type { DailyQuizState, Product, PublicEvent, User } from '../types';
import { formatCoins } from '../utils/format';
import { getProductImageSrc } from '../utils/image';
import { isDoubleCoinActive, isMarketOpenToday, MARKET_OPEN_LABEL } from '../utils/marketSchedule';
import type { TeacherTabId } from './TeacherLayout';

interface HomeTabProps {
  user: User;
  dailyQuiz: DailyQuizState | null;
  events: PublicEvent[];
  products: Product[];
  onNavigate: (tab: TeacherTabId, sub?: 'quiz' | 'event') => void;
}

export function HomeTab({ user, dailyQuiz, events, products, onNavigate }: HomeTabProps) {
  const marketOpen = isMarketOpenToday();
  const doubleCoin = isDoubleCoinActive();
  const answered = dailyQuiz?.answeredCount ?? 0;
  const limit = dailyQuiz?.dailyLimit ?? 3;
  const progressPct = Math.min(100, Math.round((answered / limit) * 100));
  const pendingEvents = events.filter((e) => !e.participated && !e.isFull);
  const featuredProducts = products.filter((p) => p.isActive && p.stock > 0).slice(0, 4);

  return (
    <div className="space-y-4">
      <InstallAppBanner />

      {/* 보유 코인 지갑 카드 */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2F6F5E] to-[#215245] p-5 text-white shadow-md">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-white/80">
              {user.department ? `${user.department} · ` : ''}
              {user.name} 선생님의 사.사 코인 지갑
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-black tracking-tight">{user.coins.toLocaleString()}</span>
              <span className="text-base font-bold text-[#FFE29A]">코인</span>
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
            <Coins className="h-6 w-6 text-[#FFE29A]" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('qr')}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-white px-3 py-2.5 text-xs font-bold text-[#2F6F5E] shadow-xs hover:bg-[#FAF7F2]"
          >
            <QrCode className="h-4 w-4" />
            {marketOpen ? '현장 QR 결제' : `${MARKET_OPEN_LABEL} QR 오픈`}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('market')}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/25"
          >
            <ShoppingBag className="h-4 w-4" />
            공예품 구경
          </button>
        </div>
      </section>

      {/* 오늘의 퀴즈 카드 */}
      <section className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECE8] px-2.5 py-0.5 text-[11px] font-bold text-[#D96B4F]">
                <BookOpenCheck className="h-3 w-3" />
                오늘의 장애인식개선 퀴즈
              </span>
              {doubleCoin ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3DC] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9A6300]">
                  🔥 보너스 이벤트 중 (40~50C)!
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EF] px-2.5 py-0.5 text-[11px] font-bold text-[#2F6F5E]">
                  12/18부터 정답 코인 상향!
                </span>
              )}
            </div>
            <h2 className="mt-2 text-base font-extrabold text-[#2C2420]">
              {answered >= limit
                ? '오늘 3문제를 모두 완료했어요!'
                : `오늘 ${limit - answered}문제가 더 남았어요`}
            </h2>
            <p className="mt-0.5 text-xs text-[#786B62]">
              매일 3문제씩 풀고 따뜻한 코인을 모아보세요
            </p>
          </div>
          <div className="text-right">
            <span className="text-xl font-black text-[#D96B4F]">
              {answered}/{limit}
            </span>
          </div>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#FAF7F2]">
          <div
            className="h-full rounded-full bg-[#D96B4F] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <button
          type="button"
          onClick={() => onNavigate('quiz', 'quiz')}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#D96B4F] py-3 text-xs font-bold text-white hover:bg-[#C0563B]"
        >
          {answered >= limit ? '오늘 푼 문제 해설 다시 보기' : '지금 바로 퀴즈 풀기'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* 깜짝 이벤트 배너 */}
      {pendingEvents.length > 0 && (
        <section
          onClick={() => onNavigate('quiz', 'event')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onNavigate('quiz', 'event');
          }}
          className="cursor-pointer rounded-3xl border border-[#E8A838]/50 bg-gradient-to-r from-[#FFF7E2] to-[#FFEBC1] p-4 shadow-2xs transition hover:brightness-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8A838] text-white">
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9A6300]">
                  <Sparkles className="h-3 w-3" />
                  참여 가능한 깜짝 이벤트 {pendingEvents.length}건!
                </p>
                <p className="text-sm font-extrabold text-[#2C2420]">{pendingEvents[0].title}</p>
                <p className="text-[11px] text-[#786B62]">
                  참여 시 최대 {formatCoins(pendingEvents[0].rewardCoins)} 보너스 지급
                </p>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-[#9A6300]" />
          </div>
        </section>
      )}

      {/* 우리반 인기 공예품 미리보기 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#2C2420]">우리반 학생 공예품</h3>
          <button
            type="button"
            onClick={() => onNavigate('market')}
            className="text-xs font-bold text-[#D96B4F] hover:underline"
          >
            전체 보기 →
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {featuredProducts.map((product) => (
            <button
              key={product.productId}
              type="button"
              onClick={() => onNavigate('market')}
              className="overflow-hidden rounded-2xl border border-[#EDE6DB] bg-white text-left shadow-2xs transition hover:-translate-y-0.5"
            >
              <img
                src={getProductImageSrc(product.productId, product.imageUrl, product.category)}
                alt={product.name}
                className="h-28 w-full object-cover"
              />
              <div className="p-3">
                <p className="truncate text-xs font-bold text-[#2C2420]">{product.name}</p>
                <p className="mt-0.5 text-[10px] text-[#786B62]">
                  {product.creatorName || '우리반'} · 남은 {product.stock}개
                </p>
                <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-[#FFF6E0] px-2 py-0.5 text-xs font-extrabold text-[#9A6300]">
                  <Coins className="h-3 w-3 text-[#E8A838]" />
                  {formatCoins(product.priceCoins)}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
