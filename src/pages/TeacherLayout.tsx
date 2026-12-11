import { BookOpenCheck, Coins, Heart, Home, QrCode, RefreshCw, ShoppingBag, User as UserIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { getConnectionConfig } from '../api/config';
import type { User } from '../types';
import { formatCoins } from '../utils/format';

export type TeacherTabId = 'home' | 'quiz' | 'qr' | 'market' | 'profile';

interface TeacherLayoutProps {
  user: User;
  activeTab: TeacherTabId;
  onChangeTab: (tab: TeacherTabId) => void;
  onRefreshUser: () => void;
  children: ReactNode;
}

export function TeacherLayout({
  user,
  activeTab,
  onChangeTab,
  onRefreshUser,
  children,
}: TeacherLayoutProps) {
  const mode = getConnectionConfig().mode;

  const navItems: Array<{ id: TeacherTabId; label: string; icon: typeof Home; highlight?: boolean }> = [
    { id: 'home', label: '홈', icon: Home },
    { id: 'quiz', label: '퀴즈', icon: BookOpenCheck },
    { id: 'qr', label: 'QR결제', icon: QrCode, highlight: true },
    { id: 'market', label: '공방', icon: ShoppingBag },
    { id: 'profile', label: '내정보', icon: UserIcon },
  ];

  return (
    <div className="min-h-dvh bg-[#FAF7F2] pb-24">
      <header className="sticky top-0 z-30 border-b border-[#EDE6DB] bg-white/90 pt-safe backdrop-blur-md">
        <div className="mx-auto flex max-w-[480px] items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D96B4F] text-white shadow-2xs">
              <Heart className="h-4 w-4 fill-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold text-[#2C2420]">사.사 (사람을 사랑하자)</span>
                {mode === 'demo' && (
                  <span className="rounded-md bg-[#FFF3DC] px-1.5 py-0.5 text-[10px] font-bold text-[#9A6300]">
                    체험
                  </span>
                )}
              </div>
              <p className="text-xs text-[#786B62]">
                {user.name} 선생님{user.department ? ` · ${user.department}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshUser}
            title="코인 잔액 새로고침"
            aria-label={`현재 보유 코인 ${formatCoins(user.coins)}, 새로고침`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8A838]/40 bg-[#FFF8E6] px-3 py-1.5 text-xs font-extrabold text-[#9A6300] transition hover:bg-[#FFF0CC]"
          >
            <Coins className="h-4 w-4 text-[#E8A838]" />
            <span>{formatCoins(user.coins)}</span>
            <RefreshCw className="h-3 w-3 opacity-60" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[480px] px-4 py-4">{children}</main>

      <nav aria-label="하단 메뉴" className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#EDE6DB] bg-white/95 pb-safe backdrop-blur-md">
        <div className="mx-auto grid max-w-[480px] grid-cols-5 items-end px-2 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            if (item.highlight) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="flex flex-col items-center justify-center pb-0.5"
                >
                  <div
                    className={`-mt-4 flex h-12 w-12 items-center justify-center rounded-2xl shadow-md transition ${
                      active
                        ? 'bg-[#2F6F5E] text-white'
                        : 'bg-[#D96B4F] text-white hover:bg-[#C0563B]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`mt-1 text-xs font-bold ${
                      active ? 'text-[#2F6F5E]' : 'text-[#D96B4F]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 transition ${
                  active ? 'text-[#D96B4F]' : 'text-[#786B62] hover:text-[#2C2420]'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : ''}`} />
                <span className={`text-xs ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
