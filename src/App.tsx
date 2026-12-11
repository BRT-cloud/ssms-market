import { Loader2, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { getStoredToken, setStoredToken } from './api/config';
import { ApiError } from './api/gasApi';
import { ConnectionSettingsModal } from './components/ConnectionSettingsModal';
import { AuthPage } from './pages/AuthPage';
import { HomeTab } from './pages/HomeTab';
import { MarketTab } from './pages/MarketTab';
import { ProfileTab } from './pages/ProfileTab';
import { QuizTab } from './pages/QuizTab';
import { TeacherLayout, type TeacherTabId } from './pages/TeacherLayout';
import type { AdminTabId } from './pages/admin/AdminLayout';
import type { DailyQuizState, Product, PublicEvent, User } from './types';
import { applyLocalDailyQuizGuard } from './utils/quizGuard';

// 초기 번들 경량화 (P2): 카메라 스캐너·관리자·인쇄 모달은 필요할 때만 지연 로드
const QrPayTab = lazy(() => import('./pages/QrPayTab').then((m) => ({ default: m.QrPayTab })));
const ProductPrintModal = lazy(() =>
  import('./components/ProductPrintModal').then((m) => ({ default: m.ProductPrintModal }))
);
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminDashboard = lazy(() =>
  import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminPosPage = lazy(() =>
  import('./pages/admin/AdminPosPage').then((m) => ({ default: m.AdminPosPage }))
);
const AdminProductsPage = lazy(() =>
  import('./pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage }))
);
const AdminQuizzesPage = lazy(() =>
  import('./pages/admin/AdminQuizzesPage').then((m) => ({ default: m.AdminQuizzesPage }))
);
const AdminEventsPage = lazy(() =>
  import('./pages/admin/AdminEventsPage').then((m) => ({ default: m.AdminEventsPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);

function SectionSpinner() {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-[#786B62]">
      <Loader2 className="h-6 w-6 animate-spin text-[#D96B4F]" />
      <p className="text-xs font-semibold">화면을 불러오고 있어요...</p>
    </div>
  );
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 선생님 앱 상태
  const [teacherTab, setTeacherTab] = useState<TeacherTabId>('home');
  const [quizInitialSub, setQuizInitialSub] = useState<'quiz' | 'event'>('quiz');
  const [dailyQuiz, setDailyQuiz] = useState<DailyQuizState | null>(null);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // 관리자 앱 상태
  const [adminTab, setAdminTab] = useState<AdminTabId>('dashboard');
  const [printProducts, setPrintProducts] = useState<Product[]>([]);

  const loadTeacherData = useCallback(async () => {
    const [meRes, dailyRes, eventRes, prodRes] = await Promise.all([
      api.getMe(),
      api.getDailyQuiz(),
      api.listEvents(),
      api.listProducts(),
    ]);
    setUser(meRes.user);
    setDailyQuiz(applyLocalDailyQuizGuard(meRes.user.userId, dailyRes));
    setEvents(eventRes);
    setProducts(prodRes);
  }, []);

  const restoreSession = useCallback(async () => {
    setBooting(true);
    setBootError('');
    try {
      if (!getStoredToken()) {
        setUser(null);
        return;
      }
      const res = await api.getMe();
      setUser(res.user);
      if (res.user.role === 'teacher') {
        const [dailyRes, eventRes, prodRes] = await Promise.all([
          api.getDailyQuiz(),
          api.listEvents(),
          api.listProducts(),
        ]);
        setDailyQuiz(applyLocalDailyQuizGuard(res.user.userId, dailyRes));
        setEvents(eventRes);
        setProducts(prodRes);
      }
    } catch (err) {
      // 인증 만료/오류인 경우에만 세션 토큰 삭제. 일시적 네트워크 오류는 재시도 화면 제공
      const isAuthErr = err instanceof ApiError && err.isAuthError;
      if (isAuthErr || !getStoredToken()) {
        setStoredToken('');
        setUser(null);
      } else {
        setBootError(
          err instanceof Error
            ? err.message
            : '서버 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.'
        );
      }
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const handleLoginSuccess = async (loggedInUser: User) => {
    setBootError('');
    setUser(loggedInUser);
    if (loggedInUser.role === 'teacher') {
      setTeacherTab('home');
      try {
        await loadTeacherData();
      } catch {
        // ignore transient refresh failure
      }
    } else {
      setAdminTab('dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // 네트워크 오류여도 로컬 로그아웃은 항상 완료
    } finally {
      setStoredToken('');
      setUser(null);
      setDailyQuiz(null);
      setEvents([]);
      setProducts([]);
      setBootError('');
    }
  };

  const handleOpenPrintAll = async () => {
    try {
      const list = await api.listProducts();
      setPrintProducts(list.filter((p) => p.isActive));
    } catch {
      // ignore
    }
  };

  if (booting) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#FAF7F2]">
        <Loader2 className="h-8 w-8 animate-spin text-[#D96B4F]" />
        <p className="text-xs font-bold text-[#786B62]">사.사 (사람을 사랑하자)를 준비하고 있어요...</p>
      </div>
    );
  }

  if (bootError && !user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF7F2] px-6 text-center">
        <div className="w-full max-w-sm space-y-4 rounded-3xl border border-[#EDE6DB] bg-white p-6 shadow-sm">
          <p className="text-sm font-extrabold text-[#2C2420]">연결을 확인하고 있어요</p>
          <p className="text-xs leading-relaxed text-[#786B62]">{bootError}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void restoreSession()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#D96B4F] py-3 text-xs font-bold text-white hover:bg-[#C0563B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              다시 시도
            </button>
            <button
              type="button"
              onClick={() => {
                setStoredToken('');
                setBootError('');
              }}
              className="rounded-2xl border border-[#EDE6DB] px-4 py-3 text-xs font-bold text-[#786B62]"
            >
              로그인 화면
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthPage
          onLoginSuccess={(u) => void handleLoginSuccess(u)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : user.role === 'admin' ? (
        <Suspense fallback={<SectionSpinner />}>
          <AdminLayout
            activeTab={adminTab}
            onChangeTab={setAdminTab}
            onOpenSettings={() => setSettingsOpen(true)}
            onLogout={() => void handleLogout()}
          >
            <Suspense fallback={<SectionSpinner />}>
              {adminTab === 'dashboard' && (
                <AdminDashboard
                  onNavigate={setAdminTab}
                  onOpenPrintAll={() => void handleOpenPrintAll()}
                />
              )}
              {adminTab === 'pos' && <AdminPosPage />}
              {adminTab === 'products' && <AdminProductsPage />}
              {adminTab === 'quizzes' && <AdminQuizzesPage />}
              {adminTab === 'events' && <AdminEventsPage />}
              {adminTab === 'users' && <AdminUsersPage />}
            </Suspense>
          </AdminLayout>
        </Suspense>
      ) : (
        <TeacherLayout
          user={user}
          activeTab={teacherTab}
          onChangeTab={(tab) => {
            if (tab === 'quiz') setQuizInitialSub('quiz');
            setTeacherTab(tab);
          }}
          onRefreshUser={() => void loadTeacherData()}
        >
          {teacherTab === 'home' && (
            <HomeTab
              user={user}
              dailyQuiz={dailyQuiz}
              events={events}
              products={products}
              onNavigate={(tab, sub) => {
                if (sub) setQuizInitialSub(sub);
                setTeacherTab(tab);
              }}
            />
          )}
          {teacherTab === 'quiz' && (
            <QuizTab
              key={quizInitialSub}
              userId={user.userId}
              initialSubTab={quizInitialSub}
              dailyQuiz={dailyQuiz}
              events={events}
              onDailyUpdated={(nextDaily, newCoins) => {
                setDailyQuiz(applyLocalDailyQuizGuard(user.userId, nextDaily));
                if (typeof newCoins === 'number') {
                  setUser((prev) => (prev ? { ...prev, coins: newCoins } : prev));
                }
              }}
              onEventsUpdated={async () => {
                const evs = await api.listEvents();
                setEvents(evs);
              }}
              onCoinsChanged={(newBalance) =>
                setUser((prev) => (prev ? { ...prev, coins: newBalance } : prev))
              }
            />
          )}
          {teacherTab === 'qr' && (
            <Suspense fallback={<SectionSpinner />}>
              <QrPayTab
                user={user}
                products={products}
                onRefreshData={loadTeacherData}
                onCoinsChanged={(newBalance) =>
                  setUser((prev) => (prev ? { ...prev, coins: newBalance } : prev))
                }
              />
            </Suspense>
          )}
          {teacherTab === 'market' && (
            <MarketTab
              products={products}
              userCoins={user.coins}
              onGoToQrPay={() => setTeacherTab('qr')}
            />
          )}
          {teacherTab === 'profile' && (
            <ProfileTab
              user={user}
              onLogout={() => void handleLogout()}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </TeacherLayout>
      )}

      {settingsOpen && (
        <ConnectionSettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onChanged={() => {
            setUser(null);
            void restoreSession();
          }}
        />
      )}

      {printProducts.length > 0 && (
        <Suspense fallback={null}>
          <ProductPrintModal products={printProducts} onClose={() => setPrintProducts([])} />
        </Suspense>
      )}
    </>
  );
}

export default App;
