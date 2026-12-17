import { SEED_EVENTS, SEED_PRODUCTS, SEED_QUIZZES } from '../data/seedData';
import {
  getQuizCoinMultiplier,
  isMarketOpenToday,
  MARKET_OPEN_LABEL,
} from '../utils/marketSchedule';
import type {
  AdminDashboardData,
  AdminEvent,
  AdminQuiz,
  AdminUserRow,
  CoinLedgerEntry,
  DailyQuizState,
  EventParticipateResult,
  Order,
  PayTokenInfo,
  PaymentReceipt,
  PosTokenLookup,
  Product,
  PublicEvent,
  PublicQuiz,
  QuizHistoryItem,
  QuizSubmitResult,
  User,
} from '../types';
import { getKstDateKey } from '../utils/format';
import { getStoredToken } from './config';

interface StoredUser extends User {
  pin: string;
}

interface StoredSession {
  token: string;
  userId: string;
  role: 'teacher' | 'admin';
  expiresAt: string;
  createdAt: string;
}

interface StoredPayToken {
  payToken: string;
  userId: string;
  expiresAt: string;
  usedAt: string;
  createdAt: string;
}

interface StoredQuizLog {
  logId: string;
  userId: string;
  quizId: string;
  dateKey: string;
  selectedIndex: number;
  isCorrect: boolean;
  earnedCoins: number;
  answeredAt: string;
}

interface StoredEventLog {
  logId: string;
  eventId: string;
  userId: string;
  isCorrect: boolean;
  earnedCoins: number;
  participatedAt: string;
  answerText?: string;
}

interface MockDb {
  adminPin: string;
  users: StoredUser[];
  sessions: StoredSession[];
  payTokens: StoredPayToken[];
  quizzes: AdminQuiz[];
  quizLogs: StoredQuizLog[];
  events: AdminEvent[];
  eventLogs: StoredEventLog[];
  products: Product[];
  orders: Order[];
  coinLedger: CoinLedgerEntry[];
}

const MOCK_DB_KEY = 'maeum_craft_mock_db_v1';
const DAILY_LIMIT = 3;

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function hashNumber(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function createInitialDb(): MockDb {
  const now = new Date().toISOString();
  const demoUser: StoredUser = {
    userId: 'usr_demo_kim',
    name: '김민수',
    department: '3학년 담임',
    pin: '1234',
    coins: 50,
    role: 'teacher',
    createdAt: now,
    lastLoginAt: now,
  };

  const demoUser2: StoredUser = {
    userId: 'usr_demo_park',
    name: '박지영',
    department: '특수교사',
    pin: '1234',
    coins: 80,
    role: 'teacher',
    createdAt: now,
    lastLoginAt: now,
  };

  return {
    adminPin: '0301',
    users: [demoUser, demoUser2],
    sessions: [],
    payTokens: [],
    quizzes: SEED_QUIZZES.map((q) => ({ ...q })),
    quizLogs: [],
    events: SEED_EVENTS.map((e) => ({ ...e })),
    eventLogs: [],
    products: SEED_PRODUCTS.map((p) => ({ ...p })),
    orders: [],
    coinLedger: [
      {
        ledgerId: 'ldg_demo_init1',
        userId: demoUser.userId,
        delta: 50,
        balanceAfter: 50,
        reasonType: 'ADMIN_ADJUST',
        refId: 'init',
        memo: '체험용 환영 코인 지급',
        createdAt: now,
      },
      {
        ledgerId: 'ldg_demo_init2',
        userId: demoUser2.userId,
        delta: 80,
        balanceAfter: 80,
        reasonType: 'ADMIN_ADJUST',
        refId: 'init',
        memo: '체험용 환영 코인 지급',
        createdAt: now,
      },
    ],
  };
}

function loadDb(): MockDb {
  try {
    const raw = localStorage.getItem(MOCK_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as MockDb;
    }
  } catch {
    // ignore parse error
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: MockDb): void {
  localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db));
}

function sanitizeUser(u: StoredUser): User {
  return {
    userId: u.userId,
    name: u.name,
    department: u.department,
    coins: u.coins,
    role: u.role,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

function requireSession(db: MockDb, role?: 'teacher' | 'admin'): StoredSession {
  const token = getStoredToken();
  if (!token) throw new Error('로그인이 필요합니다.');
  const session = db.sessions.find((s) => s.token === token);
  if (!session) throw new Error('세션이 만료되었습니다. 다시 로그인해 주세요.');
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    throw new Error('로그인 세션이 만료되었습니다.');
  }
  if (role && session.role !== role) {
    throw new Error(role === 'admin' ? '관리자 권한이 필요합니다.' : '선생님 계정으로 로그인해 주세요.');
  }
  return session;
}

function adjustCoins(
  db: MockDb,
  userId: string,
  delta: number,
  reasonType: CoinLedgerEntry['reasonType'],
  refId: string,
  memo: string
): number {
  const user = db.users.find((u) => u.userId === userId);
  if (!user) throw new Error('사용자를 찾을 수 없습니다.');
  const next = user.coins + delta;
  if (next < 0) throw new Error('보유 코인이 부족합니다.');
  user.coins = next;
  db.coinLedger.push({
    ledgerId: makeId('ldg'),
    userId,
    delta,
    balanceAfter: next,
    reasonType,
    refId,
    memo,
    createdAt: new Date().toISOString(),
  });
  return next;
}

function buildDailyQuizState(db: MockDb, userId: string): DailyQuizState {
  const dateKey = getKstDateKey();
  const activeQuizzes = db.quizzes.filter((q) => q.isActive);
  const quizMap = new Map(db.quizzes.map((q) => [q.quizId, q]));
  const userLogs = db.quizLogs.filter((l) => l.userId === userId);
  const todayLogs = userLogs.filter((l) => l.dateKey === dateKey);
  const answeredTodayIds = new Set(todayLogs.map((l) => l.quizId));
  const answeredEverIds = new Set(userLogs.map((l) => l.quizId));

  let currentQuiz: PublicQuiz | null = null;
  if (todayLogs.length < DAILY_LIMIT && activeQuizzes.length > 0) {
    const unseen = activeQuizzes.filter((q) => !answeredEverIds.has(q.quizId));
    const notToday = activeQuizzes.filter((q) => !answeredTodayIds.has(q.quizId));
    const pool = unseen.length > 0 ? unseen : notToday;
    if (pool.length > 0) {
      const idx = hashNumber(`${userId}:${dateKey}:${todayLogs.length}`) % pool.length;
      const picked = pool[idx];
      const multiplier = getQuizCoinMultiplier();
      currentQuiz = {
        quizId: picked.quizId,
        category: picked.category,
        question: picked.question,
        options: picked.options,
        rewardCoins: picked.rewardCoins * multiplier,
      };
    }
  }

  const todayHistory: QuizHistoryItem[] = todayLogs.map((l) => {
    const q = quizMap.get(l.quizId);
    return {
      logId: l.logId,
      quizId: l.quizId,
      question: q ? q.question : '(삭제된 문제)',
      options: q ? q.options : [],
      selectedIndex: l.selectedIndex,
      correctIndex: q ? q.correctIndex : 0,
      explanation: q ? q.explanation : '',
      isCorrect: l.isCorrect,
      earnedCoins: l.earnedCoins,
      answeredAt: l.answeredAt,
    };
  });

  return {
    dateKey,
    dailyLimit: DAILY_LIMIT,
    answeredCount: todayLogs.length,
    remainingCount: Math.max(0, DAILY_LIMIT - todayLogs.length),
    todayEarnedCoins: todayLogs.reduce((s, l) => s + l.earnedCoins, 0),
    currentQuiz,
    todayHistory,
  };
}

function validatePayToken(db: MockDb, payToken: string): StoredPayToken {
  const row = db.payTokens.find((t) => t.payToken === payToken);
  if (!row) throw new Error('존재하지 않는 결제 QR 코드입니다.');
  if (row.usedAt) throw new Error('이미 사용 완료된 결제 QR 코드입니다. 새로 발급받아 주세요.');
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    throw new Error('결제 QR 유효시간(5분)이 지났습니다. 새로 띄워 주세요.');
  }
  return row;
}

export async function callMockAction<T>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  // 약간의 비동기 감각 부여
  await new Promise((r) => setTimeout(r, 80));
  const db = loadDb();

  switch (action) {
    case 'health':
      return { service: 'maeum-craft-market-demo', version: '1.0.0', sheetsReady: true } as T;

    case 'auth.registerOrLogin': {
      const mode = payload.mode === 'register' ? 'register' : 'login';
      const name = String(payload.name || '').trim();
      const department = String(payload.department || '').trim();
      const pin = String(payload.pin || '').trim();
      if (!name) throw new Error('선생님 성함을 입력해 주세요.');
      if (!/^\d{4}$/.test(pin)) throw new Error('PIN 번호는 숫자 4자리로 입력해 주세요.');

      const sameNameUsers = db.users.filter((u) => u.name.trim() === name);
      if (mode === 'register') {
        if (!department) {
          throw new Error('담당/소속(예: 3학년 2반, 보건실)을 입력해 주세요. (동명이인 구분에 사용됩니다)');
        }
        const duplicate = sameNameUsers.find((u) => (u.department || '').trim() === department);
        if (duplicate) {
          throw new Error('이미 등록된 성함과 소속입니다. 로그인 탭에서 PIN 번호로 접속해 주세요.');
        }
        const now = new Date().toISOString();
        const newUser: StoredUser = {
          userId: makeId('usr'),
          name,
          department,
          pin,
          coins: 0,
          role: 'teacher',
          createdAt: now,
          lastLoginAt: now,
        };
        db.users.push(newUser);
        const token = makeId('SES');
        db.sessions.push({
          token,
          userId: newUser.userId,
          role: 'teacher',
          expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
          createdAt: now,
        });
        saveDb(db);
        return { token, user: sanitizeUser(newUser) } as T;
      }

      if (sameNameUsers.length === 0) {
        throw new Error('등록되지 않은 성함입니다. [처음 오셨나요?] 탭에서 먼저 등록해 주세요.');
      }
      let existing: StoredUser | undefined;
      if (department) {
        existing = sameNameUsers.find((u) => (u.department || '').trim() === department);
        if (!existing) {
          throw new Error('입력하신 성함과 소속이 일치하는 계정을 찾을 수 없습니다.');
        }
      } else if (sameNameUsers.length > 1) {
        throw new Error('동명이인 선생님이 계십니다. 담당/소속을 함께 입력해 로그인해 주세요.');
      } else {
        existing = sameNameUsers[0];
      }
      if (existing.pin !== pin) throw new Error('PIN 번호가 일치하지 않습니다.');
      existing.lastLoginAt = new Date().toISOString();
      const token = makeId('SES');
      db.sessions.push({
        token,
        userId: existing.userId,
        role: 'teacher',
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
        createdAt: new Date().toISOString(),
      });
      saveDb(db);
      return { token, user: sanitizeUser(existing) } as T;
    }

    case 'auth.adminLogin': {
      const pin = String(payload.pin || '').trim();
      if (pin !== db.adminPin) throw new Error('관리자 PIN 번호가 올바르지 않습니다.');
      const token = makeId('SES');
      const now = new Date().toISOString();
      db.sessions.push({
        token,
        userId: 'ADMIN',
        role: 'admin',
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
        createdAt: now,
      });
      saveDb(db);
      return {
        token,
        user: {
          userId: 'ADMIN',
          name: '담당 교사',
          department: '관리자',
          coins: 0,
          role: 'admin',
          createdAt: now,
        },
      } as T;
    }

    case 'auth.me': {
      const session = requireSession(db);
      if (session.role === 'admin') {
        return {
          user: {
            userId: 'ADMIN',
            name: '담당 교사',
            department: '관리자',
            coins: 0,
            role: 'admin',
            createdAt: session.createdAt,
          },
        } as T;
      }
      const user = db.users.find((u) => u.userId === session.userId);
      if (!user) throw new Error('사용자를 찾을 수 없습니다.');
      return { user: sanitizeUser(user) } as T;
    }

    case 'auth.changePin': {
      const session = requireSession(db, 'teacher');
      const user = db.users.find((u) => u.userId === session.userId);
      if (!user) throw new Error('사용자를 찾을 수 없습니다.');
      if (user.pin !== String(payload.currentPin || '')) throw new Error('현재 PIN 번호가 일치하지 않습니다.');
      const newPin = String(payload.newPin || '').trim();
      if (!/^\d{4}$/.test(newPin)) throw new Error('새 PIN 번호는 숫자 4자리여야 합니다.');
      user.pin = newPin;
      saveDb(db);
      return { updated: true } as T;
    }

    case 'auth.logout': {
      const token = getStoredToken();
      db.sessions = db.sessions.filter((s) => s.token !== token);
      saveDb(db);
      return { loggedOut: true } as T;
    }

    case 'quiz.getDaily': {
      const session = requireSession(db, 'teacher');
      return buildDailyQuizState(db, session.userId) as T;
    }

    case 'quiz.submit': {
      const session = requireSession(db, 'teacher');
      const quizId = String(payload.quizId || '');
      const selectedIndex = Number(payload.selectedIndex);
      const dateKey = getKstDateKey();
      const todayLogs = db.quizLogs.filter((l) => l.userId === session.userId && l.dateKey === dateKey);
      if (todayLogs.length >= DAILY_LIMIT) {
        throw new Error('오늘의 3문제를 이미 모두 풀었습니다.');
      }
      if (todayLogs.some((l) => l.quizId === quizId)) {
        throw new Error('오늘 이미 제출한 문제입니다.');
      }
      const quiz = db.quizzes.find((q) => q.quizId === quizId && q.isActive);
      if (!quiz) throw new Error('문제를 찾을 수 없습니다.');

      const isCorrect = selectedIndex === quiz.correctIndex;
      const multiplier = getQuizCoinMultiplier();
      const earnedCoins = isCorrect ? quiz.rewardCoins * multiplier : 0;
      const logId = makeId('qlg');
      db.quizLogs.push({
        logId,
        userId: session.userId,
        quizId,
        dateKey,
        selectedIndex,
        isCorrect,
        earnedCoins,
        answeredAt: new Date().toISOString(),
      });

      const user = db.users.find((u) => u.userId === session.userId)!;
      let newBalance = user.coins;
      if (earnedCoins > 0) {
        const memo = multiplier > 1 ? '오늘의 퀴즈 정답 적립 (2배 이벤트!)' : '오늘의 퀴즈 정답 적립';
        newBalance = adjustCoins(db, session.userId, earnedCoins, 'QUIZ_REWARD', logId, memo);
      }
      saveDb(db);
      const res: QuizSubmitResult = {
        isCorrect,
        correctIndex: quiz.correctIndex,
        explanation: quiz.explanation,
        earnedCoins,
        newBalance,
        daily: buildDailyQuizState(db, session.userId),
      };
      return res as T;
    }

    case 'event.list': {
      const session = requireSession(db, 'teacher');
      const list: PublicEvent[] = db.events
        .filter((e) => e.isActive)
        .map((ev) => {
          const evLogs = db.eventLogs.filter((l) => l.eventId === ev.eventId);
          const myLog = evLogs.find((l) => l.userId === session.userId);
          const autoReward =
            ev.type === 'TEXT' ? ev.secretCode.trim().toUpperCase() === 'AUTO' : true;
          return {
            eventId: ev.eventId,
            title: ev.title,
            description: ev.description,
            type: ev.type,
            question: ev.question,
            options: ev.options,
            rewardCoins: ev.rewardCoins,
            maxParticipants: ev.maxParticipants,
            participantCount: evLogs.length,
            isFull: ev.maxParticipants > 0 && evLogs.length >= ev.maxParticipants,
            participated: !!myLog,
            earnedCoins: myLog ? myLog.earnedCoins : 0,
            isCorrect: myLog ? myLog.isCorrect : false,
            autoReward,
            answerText: myLog?.answerText || '',
            pendingApproval:
              ev.type === 'TEXT' && !!myLog && !myLog.isCorrect && myLog.earnedCoins === 0,
          };
        });
      return list as T;
    }

    case 'event.participate': {
      const session = requireSession(db, 'teacher');
      const eventId = String(payload.eventId || '');
      const ev = db.events.find((e) => e.eventId === eventId && e.isActive);
      if (!ev) throw new Error('진행 중인 이벤트를 찾을 수 없습니다.');

      const evLogs = db.eventLogs.filter((l) => l.eventId === eventId);
      if (evLogs.some((l) => l.userId === session.userId)) {
        throw new Error('이미 참여한 이벤트입니다.');
      }
      if (ev.maxParticipants > 0 && evLogs.length >= ev.maxParticipants) {
        throw new Error('선착순 참여 인원이 마감되었습니다.');
      }

      let isCorrect = false;
      let answerText = '';
      let pendingApproval = false;
      let earnedCoins = 0;

      if (ev.type === 'TEXT') {
        answerText = String(payload.answerText || '').trim();
        if (!answerText) throw new Error('답변을 입력해 주세요.');
        if (answerText.length > 300) throw new Error('답변은 300자 이내로 입력해 주세요.');
        const autoReward = ev.secretCode.trim().toUpperCase() === 'AUTO';
        if (autoReward) {
          isCorrect = true;
          earnedCoins = ev.rewardCoins;
        } else {
          pendingApproval = true;
        }
      } else if (ev.type === 'CODE') {
        const input = String(payload.secretCode || '').trim().toLowerCase();
        if (!input) throw new Error('비밀코드를 입력해 주세요.');
        if (input !== ev.secretCode.trim().toLowerCase()) {
          throw new Error('비밀코드가 일치하지 않습니다.');
        }
        isCorrect = true;
        answerText = String(payload.secretCode || '').trim();
        earnedCoins = ev.rewardCoins;
      } else {
        const idx = Number(payload.selectedIndex);
        if (Number.isNaN(idx)) throw new Error('보기를 선택해 주세요.');
        isCorrect = idx === ev.correctIndex;
        earnedCoins = isCorrect ? ev.rewardCoins : 0;
      }

      const logId = makeId('elg');
      db.eventLogs.push({
        logId,
        eventId,
        userId: session.userId,
        isCorrect,
        earnedCoins,
        participatedAt: new Date().toISOString(),
        answerText,
      });

      const user = db.users.find((u) => u.userId === session.userId)!;
      let newBalance = user.coins;
      if (earnedCoins > 0) {
        newBalance = adjustCoins(db, session.userId, earnedCoins, 'EVENT_REWARD', logId, `깜짝 이벤트: ${ev.title}`);
      }
      saveDb(db);
      const res: EventParticipateResult = {
        isCorrect,
        earnedCoins,
        newBalance,
        pendingApproval,
        message: pendingApproval
          ? '참여가 접수되었습니다! 담당 교사 확인 후 코인이 지급됩니다.'
          : isCorrect
            ? '축하합니다! 이벤트 보너스 코인이 지급되었습니다.'
            : '아쉽지만 오답입니다!',
      };
      return res as T;
    }

    case 'product.list':
      return db.products as T;

    case 'pay.createToken': {
      if (!isMarketOpenToday()) {
        throw new Error(`공예품 구매는 ${MARKET_OPEN_LABEL} 현장 마켓 당일에만 가능합니다.`);
      }
      const session = requireSession(db, 'teacher');
      const user = db.users.find((u) => u.userId === session.userId)!;
      const payToken = `PTK_${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      const now = Date.now();
      const expiresAt = new Date(now + 1000 * 60 * 5).toISOString();
      db.payTokens.push({
        payToken,
        userId: session.userId,
        expiresAt,
        usedAt: '',
        createdAt: new Date(now).toISOString(),
      });
      saveDb(db);
      const info: PayTokenInfo = { payToken, expiresAt, userCoins: user.coins };
      return info as T;
    }

    case 'pay.lookupToken': {
      requireSession(db, 'admin');
      const payToken = String(payload.payToken || '').trim();
      const row = validatePayToken(db, payToken);
      const user = db.users.find((u) => u.userId === row.userId);
      if (!user) throw new Error('선생님 계정을 찾을 수 없습니다.');
      const res: PosTokenLookup = {
        payToken,
        expiresAt: row.expiresAt,
        teacher: sanitizeUser(user),
      };
      return res as T;
    }

    case 'pay.byProductQr': {
      if (!isMarketOpenToday()) {
        throw new Error(`공예품 구매는 ${MARKET_OPEN_LABEL} 현장 마켓 당일에만 가능합니다.`);
      }
      const session = requireSession(db, 'teacher');
      const productId = String(payload.productId || '');
      const quantity = Math.max(1, Math.floor(Number(payload.quantity || 1)));
      const user = db.users.find((u) => u.userId === session.userId)!;
      const prod = db.products.find((p) => p.productId === productId);
      if (!prod || !prod.isActive) throw new Error('판매 중인 공예품이 아닙니다.');
      if (prod.stock < quantity) throw new Error(`재고가 부족합니다. (남은 수량: ${prod.stock}개)`);
      const totalCoins = prod.priceCoins * quantity;
      if (user.coins < totalCoins) {
        throw new Error(`코인이 부족합니다. (보유: ${user.coins}C / 필요: ${totalCoins}C)`);
      }

      prod.stock -= quantity;
      const orderId = makeId('ord');
      const newBalance = adjustCoins(
        db,
        user.userId,
        -totalCoins,
        'PURCHASE',
        orderId,
        `${prod.name} ${quantity}개 구매 (상품 QR)`
      );
      const order: Order = {
        orderId,
        userId: user.userId,
        userName: user.name,
        productId: prod.productId,
        productName: prod.name,
        quantity,
        totalCoins,
        paymentMethod: 'PRODUCT_QR',
        processedBy: user.name,
        createdAt: new Date().toISOString(),
      };
      db.orders.push(order);
      saveDb(db);
      const receipt: PaymentReceipt = {
        orders: [order],
        totalCoins,
        newBalance,
        buyerName: user.name,
      };
      return receipt as T;
    }

    case 'pay.byPosQr': {
      if (!isMarketOpenToday()) {
        throw new Error(`공예품 구매는 ${MARKET_OPEN_LABEL} 현장 마켓 당일에만 가능합니다.`);
      }
      requireSession(db, 'admin');
      const payToken = String(payload.payToken || '').trim();
      const items = (payload.items as Array<{ productId: string; quantity: number }>) || [];
      if (items.length === 0) throw new Error('결제할 공예품을 1개 이상 선택해 주세요.');

      const tokenRow = validatePayToken(db, payToken);
      const user = db.users.find((u) => u.userId === tokenRow.userId);
      if (!user) throw new Error('선생님 계정을 찾을 수 없습니다.');

      const qtyByProduct: Record<string, number> = {};
      items.forEach((it) => {
        const pid = String(it.productId || '').trim();
        if (!pid) return;
        const qty = Math.max(1, Math.floor(Number(it.quantity || 1)));
        qtyByProduct[pid] = (qtyByProduct[pid] || 0) + qty;
      });
      const mergedIds = Object.keys(qtyByProduct);
      if (mergedIds.length === 0) throw new Error('결제할 공예품을 1개 이상 선택해 주세요.');

      let totalCoins = 0;
      const resolved = mergedIds.map((pid) => {
        const qty = qtyByProduct[pid];
        const prod = db.products.find((p) => p.productId === pid);
        if (!prod || !prod.isActive) throw new Error('판매 중지된 공예품이 포함되어 있습니다.');
        if (prod.stock < qty) throw new Error(`${prod.name}의 재고가 부족합니다. (남은 수량: ${prod.stock}개)`);
        const lineCoins = prod.priceCoins * qty;
        totalCoins += lineCoins;
        return { prod, qty, lineCoins };
      });

      if (user.coins < totalCoins) {
        throw new Error(`선생님 보유 코인이 부족합니다. (보유: ${user.coins}C / 필요: ${totalCoins}C)`);
      }

      const now = new Date().toISOString();
      const orders: Order[] = [];
      let newBalance = user.coins;
      resolved.forEach(({ prod, qty, lineCoins }) => {
        prod.stock -= qty;
        const orderId = makeId('ord');
        newBalance = adjustCoins(
          db,
          user.userId,
          -lineCoins,
          'PURCHASE',
          orderId,
          `${prod.name} ${qty}개 구매 (교실 POS)`
        );
        const order: Order = {
          orderId,
          userId: user.userId,
          userName: user.name,
          productId: prod.productId,
          productName: prod.name,
          quantity: qty,
          totalCoins: lineCoins,
          paymentMethod: 'POS_QR',
          processedBy: '교실 POS',
          createdAt: now,
        };
        db.orders.push(order);
        orders.push(order);
      });

      tokenRow.usedAt = now;
      saveDb(db);
      const receipt: PaymentReceipt = { orders, totalCoins, newBalance, buyerName: user.name };
      return receipt as T;
    }

    case 'user.history': {
      const session = requireSession(db, 'teacher');
      const orders = db.orders
        .filter((o) => o.userId === session.userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const ledger = db.coinLedger
        .filter((l) => l.userId === session.userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { orders, ledger } as T;
    }

    case 'admin.dashboard': {
      requireSession(db, 'admin');
      const dateKey = getKstDateKey();
      const todayLogs = db.quizLogs.filter((l) => l.dateKey === dateKey);
      const todayCorrect = todayLogs.filter((l) => l.isCorrect).length;
      const dash: AdminDashboardData = {
        teacherCount: db.users.length,
        todayQuizParticipants: new Set(todayLogs.map((l) => l.userId)).size,
        todayQuizAnswers: todayLogs.length,
        todayCorrectRate: todayLogs.length > 0 ? Math.round((todayCorrect / todayLogs.length) * 100) : 0,
        totalCirculatingCoins: db.users.reduce((s, u) => s + u.coins, 0),
        totalOrders: db.orders.length,
        totalSpentCoins: db.orders.reduce((s, o) => s + o.totalCoins, 0),
        activeProductCount: db.products.filter((p) => p.isActive && p.stock > 0).length,
        recentOrders: db.orders.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10),
      };
      return dash as T;
    }

    case 'admin.users': {
      requireSession(db, 'admin');
      const rows: AdminUserRow[] = db.users
        .map((u) => ({
          ...sanitizeUser(u),
          orderCount: db.orders.filter((o) => o.userId === u.userId).length,
          quizCount: db.quizLogs.filter((l) => l.userId === u.userId).length,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return rows as T;
    }

    case 'admin.adjustCoins': {
      requireSession(db, 'admin');
      const userId = String(payload.userId || '');
      const delta = Math.round(Number(payload.delta || 0));
      const memo = String(payload.memo || '관리자 코인 조정');
      if (!userId || delta === 0) throw new Error('대상과 변경할 코인을 입력해 주세요.');
      const newBalance = adjustCoins(db, userId, delta, 'ADMIN_ADJUST', makeId('adj'), memo);
      saveDb(db);
      return { userId, newBalance } as T;
    }

    case 'admin.products.save': {
      requireSession(db, 'admin');
      const isNew = !payload.productId;
      const productId = isNew ? makeId('prd') : String(payload.productId);
      const record: Product = {
        productId,
        name: String(payload.name || '').trim(),
        creatorName: String(payload.creatorName || '').trim(),
        description: String(payload.description || '').trim(),
        priceCoins: Math.max(1, Math.round(Number(payload.priceCoins || 10))),
        stock: Math.max(0, Math.round(Number(payload.stock || 0))),
        imageUrl: String(payload.imageUrl || ''),
        category: String(payload.category || '공예품').trim(),
        isActive: payload.isActive !== false,
        createdAt: String(payload.createdAt || new Date().toISOString()),
      };
      if (!record.name) throw new Error('공예품 이름을 입력해 주세요.');
      if (isNew) {
        db.products.push(record);
      } else {
        const idx = db.products.findIndex((p) => p.productId === productId);
        if (idx >= 0) db.products[idx] = record;
        else db.products.push(record);
      }
      saveDb(db);
      return record as T;
    }

    case 'admin.products.delete': {
      requireSession(db, 'admin');
      db.products = db.products.filter((p) => p.productId !== String(payload.productId || ''));
      saveDb(db);
      return { deleted: true } as T;
    }

    case 'admin.quizzes.list': {
      requireSession(db, 'admin');
      return db.quizzes as T;
    }

    case 'admin.quizzes.save': {
      requireSession(db, 'admin');
      const isNew = !payload.quizId;
      const quizId = isNew ? makeId('qiz') : String(payload.quizId);
      const options = Array.isArray(payload.options)
        ? payload.options.map((s) => String(s).trim()).filter(Boolean)
        : [];
      if (!payload.question || options.length < 2) throw new Error('질문과 보기 2개 이상을 입력해 주세요.');
      const record: AdminQuiz = {
        quizId,
        category: String(payload.category || '인식개선').trim(),
        question: String(payload.question || '').trim(),
        options,
        correctIndex: Math.min(options.length - 1, Math.max(0, Number(payload.correctIndex || 0))),
        explanation: String(payload.explanation || '').trim(),
        rewardCoins: Math.max(1, Math.round(Number(payload.rewardCoins || 10))),
        isActive: payload.isActive !== false,
        createdAt: String(payload.createdAt || new Date().toISOString()),
      };
      if (isNew) db.quizzes.push(record);
      else {
        const idx = db.quizzes.findIndex((q) => q.quizId === quizId);
        if (idx >= 0) db.quizzes[idx] = record;
        else db.quizzes.push(record);
      }
      saveDb(db);
      return record as T;
    }

    case 'admin.quizzes.delete': {
      requireSession(db, 'admin');
      db.quizzes = db.quizzes.filter((q) => q.quizId !== String(payload.quizId || ''));
      saveDb(db);
      return { deleted: true } as T;
    }

    case 'admin.events.list': {
      requireSession(db, 'admin');
      return db.events.map((ev) => {
        const evLogs = db.eventLogs.filter((l) => l.eventId === ev.eventId);
        return {
          ...ev,
          participantCount: evLogs.length,
          pendingCount:
            ev.type === 'TEXT'
              ? evLogs.filter((l) => !l.isCorrect && l.earnedCoins === 0).length
              : 0,
        };
      }) as T;
    }

    case 'admin.events.save': {
      requireSession(db, 'admin');
      const isNew = !payload.eventId;
      const eventId = isNew ? makeId('evt') : String(payload.eventId);
      const type = payload.type === 'CODE' ? 'CODE' : payload.type === 'TEXT' ? 'TEXT' : 'QUIZ';
      const options = Array.isArray(payload.options)
        ? payload.options.map((s) => String(s).trim()).filter(Boolean)
        : [];
      if (!payload.title) throw new Error('이벤트 제목을 입력해 주세요.');
      if (type === 'CODE' && !payload.secretCode) throw new Error('비밀코드를 입력해 주세요.');
      if (type === 'QUIZ' && (!payload.question || options.length < 2)) {
        throw new Error('퀴즈형 이벤트는 질문과 보기 2개 이상이 필요합니다.');
      }

      const secretCodeValue =
        type === 'TEXT'
          ? String(payload.secretCode || '').trim().toUpperCase() === 'AUTO'
            ? 'AUTO'
            : 'MANUAL'
          : String(payload.secretCode || '').trim();

      const existingCount = db.eventLogs.filter((l) => l.eventId === eventId).length;
      const record: AdminEvent = {
        eventId,
        title: String(payload.title || '').trim(),
        description: String(payload.description || '').trim(),
        type,
        question: String(payload.question || '').trim(),
        options,
        correctIndex: type === 'QUIZ' ? Number(payload.correctIndex || 0) : 0,
        secretCode: secretCodeValue,
        rewardCoins: Math.max(1, Math.round(Number(payload.rewardCoins || 20))),
        maxParticipants: Math.max(0, Math.round(Number(payload.maxParticipants || 0))),
        participantCount: existingCount,
        isActive: payload.isActive !== false,
        createdAt: String(payload.createdAt || new Date().toISOString()),
      };
      if (isNew) db.events.push(record);
      else {
        const idx = db.events.findIndex((e) => e.eventId === eventId);
        if (idx >= 0) db.events[idx] = record;
        else db.events.push(record);
      }
      saveDb(db);
      return record as T;
    }

    case 'admin.events.delete': {
      requireSession(db, 'admin');
      db.events = db.events.filter((e) => e.eventId !== String(payload.eventId || ''));
      saveDb(db);
      return { deleted: true } as T;
    }

    case 'admin.events.submissions': {
      requireSession(db, 'admin');
      const eventId = String(payload.eventId || '');
      return db.eventLogs
        .filter((l) => l.eventId === eventId)
        .map((l) => {
          const u = db.users.find((x) => x.userId === l.userId);
          return {
            logId: l.logId,
            eventId: l.eventId,
            userId: l.userId,
            userName: u ? u.name : '(알 수 없음)',
            department: u ? u.department : '',
            answerText: l.answerText || '',
            isCorrect: l.isCorrect,
            earnedCoins: l.earnedCoins,
            participatedAt: l.participatedAt,
          };
        })
        .sort((a, b) => b.participatedAt.localeCompare(a.participatedAt)) as T;
    }

    case 'admin.events.approve': {
      requireSession(db, 'admin');
      const logId = String(payload.logId || '');
      const log = db.eventLogs.find((l) => l.logId === logId);
      if (!log) throw new Error('참여 기록을 찾을 수 없습니다.');
      if (log.earnedCoins > 0 || log.isCorrect) {
        throw new Error('이미 코인이 지급된 참여 기록입니다.');
      }
      const ev = db.events.find((e) => e.eventId === log.eventId);
      if (!ev) throw new Error('해당 이벤트를 찾을 수 없습니다.');
      const newBalance = adjustCoins(
        db,
        log.userId,
        ev.rewardCoins,
        'EVENT_REWARD',
        logId,
        `이벤트 승인 지급: ${ev.title}`
      );
      log.isCorrect = true;
      log.earnedCoins = ev.rewardCoins;
      saveDb(db);
      return { approved: true, earnedCoins: ev.rewardCoins, newBalance } as T;
    }

    case 'admin.orders': {
      requireSession(db, 'admin');
      return db.orders.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) as T;
    }

    case 'admin.changeAdminPin': {
      requireSession(db, 'admin');
      if (String(payload.currentPin || '') !== db.adminPin) {
        throw new Error('현재 관리자 PIN이 일치하지 않습니다.');
      }
      const newPin = String(payload.newPin || '').trim();
      if (!/^\d{4}$/.test(newPin)) throw new Error('새 관리자 PIN은 숫자 4자리여야 합니다.');
      db.adminPin = newPin;
      saveDb(db);
      return { updated: true } as T;
    }

    default:
      throw new Error(`알 수 없는 요청: ${action}`);
  }
}

export function getDemoPayTokenForPos(): string | null {
  const db = loadDb();
  const demoUser = db.users[0];
  if (!demoUser) return null;
  const payToken = `PTK_DEMO_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  db.payTokens.push({
    payToken,
    userId: demoUser.userId,
    expiresAt: new Date(Date.now() + 1000 * 60 * 5).toISOString(),
    usedAt: '',
    createdAt: new Date().toISOString(),
  });
  saveDb(db);
  return payToken;
}
