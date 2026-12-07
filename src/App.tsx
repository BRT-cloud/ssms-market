import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { getStoredToken, setStoredToken } from './api/config';
import { ConnectionSettingsModal } from './components/ConnectionSettingsModal';
import { ProductPrintModal } from './components/ProductPrintModal';
import { AuthPage } from './pages/AuthPage';
import { HomeTab } from './pages/HomeTab';
import { MarketTab } from './pages/MarketTab';
import { ProfileTab } from './pages/ProfileTab';
import { QrPayTab } from './pages/QrPayTab';
import { QuizTab } from './pages/QuizTab';
import { TeacherLayout, type TeacherTabId } from './pages/TeacherLayout';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminEventsPage } from './pages/admin/AdminEventsPage';
import { AdminLayout, type AdminTabId } from './pages/admin/AdminLayout';
import { AdminPosPage } from './pages/admin/AdminPosPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminQuizzesPage } from './pages/admin/AdminQuizzesPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import type { DailyQuizState, Product, PublicEvent, User } from './types';

export function App() {
  const [booting, setBooting] = useState(true);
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
    setDailyQuiz(dailyRes);
    setEvents(eventRes);
    setProducts(prodRes);
  }, []);

  const restoreSession = useCallback(async () => {
    setBooting(true);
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
        setDailyQuiz(dailyRes);
        setEvents(eventRes);
        setProducts(prodRes);
      }
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const handleLoginSuccess = async (loggedInUser: User) => {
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
    await api.logout();
    setUser(null);
    setDailyQuiz(null);
    setEvents([]);
  };

  const handleOpenPrintAll = async () => {
    const list = await api.listProducts();
    setPrintProducts(list.filter((p) => p.isActive));
  };

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF7F2]">
        <Loader2 className="h-8 w-8 animate-spin text-[#D96B4F]" />
        <p className="text-xs font-bold text-[#786B62]">마음공방을 준비하고 있어요...</p>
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
        <AdminLayout
          activeTab={adminTab}
          onChangeTab={setAdminTab}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={() => void handleLogout()}
        >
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
        </AdminLayout>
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
              initialSubTab={quizInitialSub}
              dailyQuiz={dailyQuiz}
              events={events}
              onDailyUpdated={(nextDaily, newCoins) => {
                setDailyQuiz(nextDaily);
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
            <QrPayTab
              user={user}
              products={products}
              onRefreshData={loadTeacherData}
              onCoinsChanged={(newBalance) =>
                setUser((prev) => (prev ? { ...prev, coins: newBalance } : prev))
              }
            />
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

      <ConnectionSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onChanged={() => {
          setUser(null);
          void restoreSession();
        }}
      />

      <ProductPrintModal products={printProducts} onClose={() => setPrintProducts([])} />
    </>
  );
}

export default App;
