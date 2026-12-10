import type { DailyQuizState } from '../types';

const STORAGE_KEY = 'maeum_daily_quiz_guard_v1';

interface GuardRecord {
  dateKey: string;
  quizIds: string[];
}

function getKstDateKeyClient(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function readStore(): Record<string, GuardRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GuardRecord>) : {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, GuardRecord>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function recordLocalQuizSolved(userId: string, dateKey: string, quizId: string): void {
  if (!userId || !quizId) return;
  const key = dateKey || getKstDateKeyClient();
  const store = readStore();
  const prev = store[userId];
  const ids = prev && prev.dateKey === key ? prev.quizIds : [];
  if (!ids.includes(quizId)) {
    ids.push(quizId);
  }
  store[userId] = { dateKey: key, quizIds: ids };
  writeStore(store);
}

export function applyLocalDailyQuizGuard(userId: string, daily: DailyQuizState): DailyQuizState {
  const limit = daily.dailyLimit || 3;
  const key = daily.dateKey || getKstDateKeyClient();
  const store = readStore();
  const rec = store[userId];
  const localIds = rec && rec.dateKey === key ? rec.quizIds : [];

  // 서버 기록과 로컬 기록을 합산(중복 제거)해 하루 3문제를 절대 초과하지 않도록 보장
  const mergedIds = new Set<string>([
    ...daily.todayHistory.map((h) => h.quizId),
    ...localIds,
  ]);

  const effectiveAnswered = Math.min(limit, Math.max(daily.answeredCount, mergedIds.size));
  const remainingCount = Math.max(0, limit - effectiveAnswered);

  return {
    ...daily,
    dailyLimit: limit,
    answeredCount: effectiveAnswered,
    remainingCount,
    currentQuiz: remainingCount <= 0 ? null : daily.currentQuiz,
  };
}
