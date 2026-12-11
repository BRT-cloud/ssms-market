import {
  BookOpenCheck,
  Cloud,
  Gift,
  LayoutDashboard,
  LogOut,
  Package,
  ScanLine,
  Shield,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { getConnectionConfig, isConnectionSettingsAllowed } from '../../api/config';

export type AdminTabId = 'dashboard' | 'pos' | 'products' | 'quizzes' | 'events' | 'users';

interface AdminLayoutProps {
  activeTab: AdminTabId;
  onChangeTab: (tab: AdminTabId) => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function AdminLayout({
  activeTab,
  onChangeTab,
  onOpenSettings,
  onLogout,
  children,
}: AdminLayoutProps) {
  const mode = getConnectionConfig().mode;
  const showSettings = isConnectionSettingsAllowed();

  const tabs: Array<{ id: AdminTabId; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: '대시보드', icon: LayoutDashboard },
    { id: 'pos', label: '교실 POS', icon: ScanLine },
    { id: 'products', label: '공예품 · QR', icon: Package },
    { id: 'quizzes', label: '퀴즈 관리', icon: BookOpenCheck },
    { id: 'events', label: '이벤트 관리', icon: Gift },
    { id: 'users', label: '선생님 · 주문', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2]">
      <header className="sticky top-0 z-30 border-b border-[#EDE6DB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2F6F5E] text-white">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[#2C2420]">사.사 (사람을 사랑하자) 관리자</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    mode === 'gas'
                      ? 'bg-[#E6F4EF] text-[#2F6F5E]'
                      : 'bg-[#FFF3DC] text-[#9A6300]'
                  }`}
                >
                  {mode === 'gas' ? 'Google Sheets' : '데모 모드'}
                </span>
              </div>
              <p className="text-[11px] text-[#786B62]">담당 교사용 운영 · POS · QR 관리</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {showSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EDE6DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#2C2420] hover:bg-[#FAF7F2]"
              >
                <Cloud className="h-3.5 w-3.5 text-[#2F6F5E]" />
                연동 설정
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#A93D23] hover:bg-[#FDECE8]"
            >
              <LogOut className="h-3.5 w-3.5" />
              나가기
            </button>
          </div>
        </div>

        <div className="border-t border-[#EDE6DB] bg-[#FAF7F2]/60">
          <div className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#2F6F5E] text-white shadow-2xs'
                      : 'text-[#786B62] hover:bg-white hover:text-[#2C2420]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
