import { BookOpen, Cloud, Coins, Heart, KeyRound, Loader2, Shield, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api';
import { getConnectionConfig, isConnectionSettingsAllowed } from '../api/config';
import { InstallAppButton } from '../components/InstallAppBanner';
import type { User } from '../types';

interface AuthPageProps {
  onLoginSuccess: (user: User) => void;
  onOpenSettings: () => void;
}

export function AuthPage({ onLoginSuccess, onOpenSettings }: AuthPageProps) {
  const config = getConnectionConfig();
  const showSettings = isConnectionSettingsAllowed();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminError, setAdminError] = useState('');

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('선생님 성함을 입력해 주세요.');
      return;
    }
    if (tab === 'register' && !department.trim()) {
      setError('담당/소속(예: 3학년 2반, 보건실)을 입력해 주세요.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('4자리 숫자 PIN 번호를 입력해 주세요.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.registerOrLogin({
        mode: tab,
        name: name.trim(),
        department: department.trim(),
        pin,
      });
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '접속에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.registerOrLogin({
        mode: 'login',
        name: '김민수',
        pin: '1234',
      });
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '체험 로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    if (!/^\d{4}$/.test(adminPin)) {
      setAdminError('관리자 PIN 4자리를 입력해 주세요.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.adminLogin(adminPin);
      onLoginSuccess(res.user);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : '관리자 로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF7F2] px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {(config.mode === 'demo' || showSettings) && (
          <div className="flex items-center justify-between">
            {config.mode === 'demo' ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF3DC] px-3 py-1 text-xs font-bold text-[#9A6300]">
                <span className="h-2 w-2 rounded-full bg-[#E8A838]" />
                데모 모드 (즉시 체험 가능)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EF] px-3 py-1 text-xs font-bold text-[#2F6F5E]">
                <span className="h-2 w-2 rounded-full bg-[#2F6F5E]" />
                Google Sheets 연동됨
              </span>
            )}
            {showSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EDE6DB] bg-white px-3 py-1 text-xs font-semibold text-[#786B62] shadow-2xs hover:bg-[#FAF7F2]"
              >
                <Cloud className="h-3.5 w-3.5 text-[#2F6F5E]" />
                연동 설정
              </button>
            )}
          </div>
        )}

        <div className="overflow-hidden rounded-3xl border border-[#EDE6DB] bg-white shadow-sm">
          <div className="bg-gradient-to-br from-[#D96B4F] to-[#C85A3F] px-6 py-7 text-center text-white">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 shadow-inner">
              <Heart className="h-7 w-7 fill-white text-white" />
            </div>
            <p className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-medium">
              <Sparkles className="h-3 w-3" />
              장애인식개선 퀴즈 × 우리반 공예품 마켓
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight">사.사 (사람을 사랑하자)</h1>
            <p className="mt-1 text-xs text-white/85">
              1일 3문제 퀴즈로 코인을 모아 학생들의 정성 어린 작품을 만나보세요
            </p>
          </div>

          <div className="p-6">
            <div className="mb-5 grid grid-cols-2 rounded-2xl bg-[#FAF7F2] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                  tab === 'login'
                    ? 'bg-white text-[#D96B4F] shadow-xs'
                    : 'text-[#786B62] hover:text-[#2C2420]'
                }`}
              >
                <UserCheck className="h-4 w-4" />
                선생님 로그인
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                  tab === 'register'
                    ? 'bg-white text-[#D96B4F] shadow-xs'
                    : 'text-[#786B62] hover:text-[#2C2420]'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                처음 오셨나요?
              </button>
            </div>

            <form onSubmit={handleTeacherSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#2C2420]">선생님 성함</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 김민수"
                  className="w-full rounded-xl border border-[#EDE6DB] bg-[#FAF7F2]/50 px-4 py-3 text-sm text-[#2C2420] outline-none focus:border-[#D96B4F] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#2C2420]">
                  담당/소속{' '}
                  <span className="font-normal text-[#786B62]">
                    {tab === 'register' ? '(필수 · 동명이인 구분)' : '(동명이인일 때 입력)'}
                  </span>
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="예: 3학년 2반, 보건실, 행정실"
                  className="w-full rounded-xl border border-[#EDE6DB] bg-[#FAF7F2]/50 px-4 py-3 text-sm text-[#2C2420] outline-none focus:border-[#D96B4F] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#2C2420]">
                  간편 PIN 번호 (숫자 4자리)
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#786B62]" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full rounded-xl border border-[#EDE6DB] bg-[#FAF7F2]/50 py-3 pr-4 pl-10 text-base font-bold tracking-[0.4em] text-[#2C2420] outline-none focus:border-[#D96B4F] focus:bg-white"
                  />
                </div>
                {tab === 'register' && (
                  <p className="mt-1 text-[11px] text-[#786B62]">
                    다음 접속 시 사용할 4자리 숫자를 정해주세요.
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-[#FDECE8] px-3.5 py-2.5 text-xs font-medium text-[#A93D23]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D96B4F] py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#C0563B] disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {tab === 'login' ? '입장하기' : '등록하고 바로 시작하기'}
              </button>
            </form>

            {config.mode === 'demo' && (
              <div className="mt-4 rounded-2xl border border-[#E8A838]/40 bg-[#FFF9EC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1 text-xs font-bold text-[#8A5A00]">
                      <Coins className="h-3.5 w-3.5 text-[#E8A838]" />
                      데모 체험 계정 (50코인 보유)
                    </p>
                    <p className="mt-0.5 text-xs text-[#786B62]">
                      이름: <b>김민수</b> / PIN: <b>1234</b> (관리자 PIN: <b>0301</b>)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleQuickDemoLogin()}
                    disabled={loading}
                    className="shrink-0 rounded-xl bg-[#E8A838] px-3 py-2 text-xs font-bold text-[#2C2420] hover:bg-[#D89726]"
                  >
                    바로 체험
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <InstallAppButton variant="card" />

        <a
          href="/guide.html"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#EDE6DB] bg-white px-4 py-3 text-xs font-bold text-[#2F6F5E] shadow-2xs transition hover:border-[#2F6F5E]/40 hover:bg-[#E6F4EF]/40"
        >
          <BookOpen className="h-4 w-4 text-[#2F6F5E]" />
          <span>처음 쓰시나요? 사용 방법 카드뉴스 보기</span>
        </a>

        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              setShowAdminModal(true);
              setAdminError('');
              setAdminPin('');
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-[#786B62] hover:bg-white hover:text-[#2C2420]"
          >
            <Shield className="h-3.5 w-3.5 text-[#2F6F5E]" />
            담당 교사(관리자) 로그인
          </button>
        </div>
      </div>

      {showAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-3xl border border-[#EDE6DB] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F4EF] text-[#2F6F5E]">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#2C2420]">담당 교사 로그인</h3>
                <p className="text-xs text-[#786B62]">관리자 전용 PIN 4자리를 입력하세요</p>
              </div>
            </div>
            <form onSubmit={handleAdminSubmit} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="관리자 PIN 4자리"
                autoFocus
                className="w-full rounded-xl border border-[#EDE6DB] bg-[#FAF7F2] px-4 py-3 text-center text-lg font-bold tracking-[0.5em] text-[#2C2420] outline-none focus:border-[#2F6F5E]"
              />
              {adminError && (
                <p className="rounded-lg bg-[#FDECE8] px-3 py-2 text-xs text-[#A93D23]">{adminError}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdminModal(false)}
                  className="flex-1 rounded-xl border border-[#EDE6DB] py-2.5 text-xs font-bold text-[#786B62]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-xl bg-[#2F6F5E] py-2.5 text-xs font-bold text-white hover:bg-[#235447]"
                >
                  접속
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
