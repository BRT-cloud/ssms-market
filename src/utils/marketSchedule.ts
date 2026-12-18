// 공예품 현장 QR 결제 오픈 일정 (한국 시간 기준 12월 23일 당일만 활성화)
export const MARKET_OPEN_MONTH = 12;
export const MARKET_OPEN_DAY = 23;
export const MARKET_OPEN_LABEL = '12월 23일(수)';

export function getKstNowParts(): { year: number; month: number; day: number; dateKey: string } {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return { year, month, day, dateKey: `${year}-${mm}-${dd}` };
}

export function isMarketOpenToday(): boolean {
  const { month, day } = getKstNowParts();
  return month === MARKET_OPEN_MONTH && day === MARKET_OPEN_DAY;
}

// 12월 18일부터 퀴즈 정답 코인 2배 이벤트
export const DOUBLE_COIN_START_DATE = '2026-12-18';

export function isDoubleCoinActive(): boolean {
  return getKstNowParts().dateKey >= DOUBLE_COIN_START_DATE;
}

export function calculateQuizRewardCoins(baseReward: number): number {
  const base = Number(baseReward || 10);
  if (!isDoubleCoinActive()) return base;
  if (base <= 10) return 40;
  if (base <= 15) return 50;
  return base * 2;
}

/** 12월 23일까지 남은 일수 (양수: 오픈 전, 0: 당일, 음수: 종료 후) */
export function getDaysUntilMarketOpen(): number {
  const { year, month, day } = getKstNowParts();
  const todayUtc = Date.UTC(year, month - 1, day);
  const openUtc = Date.UTC(year, MARKET_OPEN_MONTH - 1, MARKET_OPEN_DAY);
  return Math.round((openUtc - todayUtc) / (1000 * 60 * 60 * 24));
}
