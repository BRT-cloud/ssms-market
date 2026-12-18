/**
 * 사.사 (사람을 사랑하자) — 우리반 공예품 QR 코인 마켓 × 장애인식개선 퀴즈
 * Google Apps Script 서버리스 백엔드
 *
 * 사용 방법:
 * 1. 새 Google 스프레드시트를 생성하고 [확장 프로그램] -> [Apps Script]를 엽니다.
 * 2. 이 파일 내용을 Code.gs에 붙여넣고 저장합니다.
 * 3. 상단 함수 선택에서 setupSheets 를 선택하고 [실행]합니다.
 * 4. [배포] -> [새 배포] -> 유형: [웹 앱], 다음 사용자로 실행: [나], 액세스 권한: [모든 사용자] 로 배포합니다.
 * 5. 발급된 웹 앱 URL을 프론트엔드(.env의 VITE_GAS_API_URL 또는 앱 내 연동 설정)에 입력합니다.
 */

const SHEET_NAMES = {
  USERS: 'Users',
  SESSIONS: 'Sessions',
  PAY_TOKENS: 'PayTokens',
  QUIZZES: 'Quizzes',
  QUIZ_LOGS: 'QuizLogs',
  EVENTS: 'Events',
  EVENT_LOGS: 'EventLogs',
  PRODUCTS: 'Products',
  ORDERS: 'Orders',
  COIN_LEDGER: 'CoinLedger',
};

const HEADERS = {
  Users: ['userId', 'name', 'department', 'pinHash', 'pinSalt', 'coins', 'role', 'createdAt', 'lastLoginAt'],
  Sessions: ['token', 'userId', 'role', 'expiresAt', 'createdAt'],
  PayTokens: ['payToken', 'userId', 'expiresAt', 'usedAt', 'createdAt'],
  Quizzes: ['quizId', 'category', 'question', 'optionsJson', 'correctIndex', 'explanation', 'rewardCoins', 'isActive', 'createdAt'],
  QuizLogs: ['logId', 'userId', 'quizId', 'dateKey', 'selectedIndex', 'isCorrect', 'earnedCoins', 'answeredAt'],
  Events: ['eventId', 'title', 'description', 'type', 'question', 'optionsJson', 'correctIndex', 'secretCode', 'rewardCoins', 'maxParticipants', 'isActive', 'startsAt', 'endsAt', 'createdAt'],
  EventLogs: ['logId', 'eventId', 'userId', 'isCorrect', 'earnedCoins', 'participatedAt', 'answerText'],
  Products: ['productId', 'name', 'creatorName', 'description', 'priceCoins', 'stock', 'imageUrl', 'category', 'isActive', 'createdAt'],
  Orders: ['orderId', 'userId', 'userName', 'productId', 'productName', 'quantity', 'totalCoins', 'paymentMethod', 'processedBy', 'createdAt'],
  CoinLedger: ['ledgerId', 'userId', 'delta', 'balanceAfter', 'reasonType', 'refId', 'memo', 'createdAt'],
};

// 시트 자동 형변환(날짜/숫자)을 막기 위해 텍스트로 고정할 컬럼 외의 숫자·불리언 컬럼 목록
const NUMERIC_OR_BOOL_COLUMNS = {
  coins: true,
  correctIndex: true,
  rewardCoins: true,
  selectedIndex: true,
  earnedCoins: true,
  maxParticipants: true,
  priceCoins: true,
  stock: true,
  quantity: true,
  totalCoins: true,
  delta: true,
  balanceAfter: true,
  isActive: true,
  isCorrect: true,
};

const APP_VERSION = '1.3.1';
const DAILY_QUIZ_LIMIT = 3;
const MARKET_OPEN_MMDD = '12-23'; // 현장 QR 결제 활성화 날짜 (12월 23일 당일만)
const DOUBLE_COIN_START_DATE = '2026-12-18'; // 12월 18일부터 퀴즈 정답 코인 상향 이벤트 (40~50C)
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 선생님 세션 30일
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 관리자 세션 12시간
const PAY_TOKEN_TTL_MS = 1000 * 60 * 5; // 5분
const DEFAULT_ADMIN_PIN = '0301';
const MAX_IMAGE_URL_LENGTH = 45000; // 시트 셀 최대 50,000자 제한 대비

// 로그인/코드 대입 공격 방지 (CacheService 기반)
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_SECONDS = 60 * 10; // 10분
const EVENT_CODE_MAX_FAILURES = 5;

// 요청 단위 시트 읽기 캐시 (doPost 시작 시 초기화)
let REQUEST_CACHE = {};
let SPREADSHEET_TZ = '';

// ============================================================================
// HTTP 진입점
// ============================================================================

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetsReady = Object.keys(HEADERS).every((name) => !!ss.getSheetByName(name));
  return jsonResponse({
    ok: true,
    data: {
      service: 'maeum-craft-market',
      version: APP_VERSION,
      sheetsReady,
      serverTime: nowIso(),
    },
  });
}

function doPost(e) {
  REQUEST_CACHE = {};
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(rawBody);
    const props = PropertiesService.getScriptProperties();
    const requiredSecret = props.getProperty('APP_SECRET') || '';

    if (requiredSecret && body.secret !== requiredSecret) {
      return jsonResponse({ ok: false, error: '인증 시크릿 키가 일치하지 않습니다.' });
    }

    const action = String(body.action || '');
    const payload = body.payload || {};
    const token = body.token ? String(body.token) : '';

    // 읽기 전용 액션은 락 없이 빠르게 처리
    if (action === 'health') {
      return doGet();
    }
    if (action === 'product.list') {
      return jsonResponse({ ok: true, data: handleProductList() });
    }
    if (action === 'auth.me') {
      const session = requireSession(token);
      return jsonResponse({ ok: true, data: handleAuthMe(session) });
    }
    if (action === 'quiz.getDaily') {
      const session = requireTeacherSession(token);
      return jsonResponse({ ok: true, data: handleQuizGetDaily(session.userId) });
    }
    if (action === 'event.list') {
      const session = requireTeacherSession(token);
      return jsonResponse({ ok: true, data: handleEventList(session.userId) });
    }
    if (action === 'user.history') {
      const session = requireTeacherSession(token);
      return jsonResponse({ ok: true, data: handleUserHistory(session.userId) });
    }
    if (action === 'pay.lookupToken') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handlePayLookupToken(payload) });
    }
    if (action === 'admin.dashboard') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handleAdminDashboard() });
    }
    if (action === 'admin.users') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handleAdminUsers() });
    }
    if (action === 'admin.quizzes.list') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handleAdminQuizzesList() });
    }
    if (action === 'admin.events.list') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handleAdminEventsList() });
    }
    if (action === 'admin.events.submissions') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handleAdminEventSubmissions(payload) });
    }
    if (action === 'admin.orders') {
      requireAdminSession(token);
      return jsonResponse({ ok: true, data: handleAdminOrders() });
    }

    // 쓰기/결제/로그인 액션은 ScriptLock으로 동시성 제어
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) {
      return jsonResponse({
        ok: false,
        error: '지금 접속한 선생님이 많아 처리가 지연되고 있어요. 잠시 후 다시 시도해 주세요.',
      });
    }
    try {
      switch (action) {
        case 'auth.registerOrLogin':
          return jsonResponse({ ok: true, data: handleRegisterOrLogin(payload) });
        case 'auth.adminLogin':
          return jsonResponse({ ok: true, data: handleAdminLogin(payload) });
        case 'auth.changePin': {
          const session = requireTeacherSession(token);
          return jsonResponse({ ok: true, data: handleChangePin(session.userId, payload) });
        }
        case 'auth.logout':
          return jsonResponse({ ok: true, data: handleLogout(token) });
        case 'quiz.submit': {
          const session = requireTeacherSession(token);
          return jsonResponse({ ok: true, data: handleQuizSubmit(session.userId, payload) });
        }
        case 'event.participate': {
          const session = requireTeacherSession(token);
          return jsonResponse({ ok: true, data: handleEventParticipate(session.userId, payload) });
        }
        case 'pay.createToken': {
          const session = requireTeacherSession(token);
          return jsonResponse({ ok: true, data: handlePayCreateToken(session.userId) });
        }
        case 'pay.byProductQr': {
          const session = requireTeacherSession(token);
          return jsonResponse({ ok: true, data: handlePayByProductQr(session.userId, payload) });
        }
        case 'pay.byPosQr': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handlePayByPosQr(payload) });
        }
        case 'admin.adjustCoins': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminAdjustCoins(payload) });
        }
        case 'admin.products.save': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminProductSave(payload) });
        }
        case 'admin.products.delete': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminProductDelete(payload) });
        }
        case 'admin.quizzes.save': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminQuizSave(payload) });
        }
        case 'admin.quizzes.delete': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminQuizDelete(payload) });
        }
        case 'admin.events.save': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminEventSave(payload) });
        }
        case 'admin.events.delete': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminEventDelete(payload) });
        }
        case 'admin.events.approve': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminEventApprove(payload) });
        }
        case 'admin.changeAdminPin': {
          requireAdminSession(token);
          return jsonResponse({ ok: true, data: handleAdminChangePin(payload) });
        }
        default:
          return jsonResponse({ ok: false, error: '지원하지 않는 요청입니다: ' + action });
      }
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// 스프레드시트 상단 메뉴 및 관리 편의 함수
// ============================================================================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('사.사 (사람을 사랑하자) 관리')
    .addItem('시트 및 기본 데이터 초기화 (최초 1회)', 'setupSheets')
    .addItem('신규 기본 퀴즈 자동 추가 (중복 제외)', 'syncSeedQuizzes')
    .addItem('빈 상품ID · 활성상태 자동 채우기', 'fillMissingProductIds')
    .addItem('기존 시트 데이터 형식 정리 (v1.1 업데이트 시 1회)', 'normalizeExistingSheets')
    .addSeparator()
    .addItem('만료된 세션·결제토큰 정리', 'cleanupExpired')
    .addItem('매일 자동 정리 트리거 설치', 'installCleanupTrigger')
    .addSeparator()
    .addItem('관리자 PIN을 0301로 초기화', 'resetAdminPin')
    .addToUi();
}

// v1.0 시트에서 자동 형변환된 날짜/숫자 값을 텍스트로 되돌리고, 이후 형변환을 막는 서식을 적용합니다.
function normalizeExistingSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let fixedCells = 0;
  Object.keys(HEADERS).forEach((sheetName) => {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    applyTextFormats(sheet, sheetName);
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return;
    const headers = HEADERS[sheetName];
    const range = sheet.getRange(2, 1, lastRow - 1, headers.length);
    const values = range.getValues();
    let changed = false;
    values.forEach((row) => {
      headers.forEach((h, idx) => {
        if (NUMERIC_OR_BOOL_COLUMNS[h]) return;
        const v = row[idx];
        if (v instanceof Date || typeof v === 'number') {
          row[idx] = normalizeCell(h, v);
          changed = true;
          fixedCells += 1;
        }
      });
    });
    if (changed) range.setValues(values);
  });
  REQUEST_CACHE = {};
  return notifyUser(
    '형식 정리 완료: ' +
      fixedCells +
      '개 셀을 텍스트로 변환했습니다.\n※ 앞자리 0이 사라진 숫자 비밀코드(예: 0505 → 505)는 Events 시트에서 직접 다시 입력해 주세요.'
  );
}

function cleanupExpired() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return '다른 작업이 진행 중이라 정리를 건너뛰었습니다.';
  try {
    return cleanupExpiredUnlocked();
  } finally {
    lock.releaseLock();
  }
}

function cleanupExpiredUnlocked() {
  REQUEST_CACHE = {};
  const nowMs = Date.now();
  const removedSessions = deleteRowsWhere(SHEET_NAMES.SESSIONS, (row) => {
    const t = new Date(row.expiresAt).getTime();
    return !t || t < nowMs;
  });
  const removedTokens = deleteRowsWhere(SHEET_NAMES.PAY_TOKENS, (row) => {
    const t = new Date(row.expiresAt).getTime();
    // 사용 완료되었거나 만료 후 1시간 지난 토큰 삭제
    return !!row.usedAt || !t || t < nowMs - 1000 * 60 * 60;
  });
  return notifyUser('정리 완료: 세션 ' + removedSessions + '건, 결제토큰 ' + removedTokens + '건 삭제');
}

function installCleanupTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'cleanupExpired')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('cleanupExpired').timeBased().everyDays(1).atHour(3).create();
  return notifyUser('매일 새벽 3시에 만료 데이터를 자동 정리하도록 설정했습니다.');
}

function syncSeedQuizzes() {
  const sheet = getSheet(SHEET_NAMES.QUIZZES);
  const existing = readObjects(SHEET_NAMES.QUIZZES);
  const existingIds = new Set(existing.map((q) => String(q.quizId).trim()));
  const now = nowIso();
  const toAdd = getSeedQuizzes().filter((q) => !existingIds.has(q.quizId));

  if (toAdd.length === 0) {
    return notifyUser('이미 모든 기본 퀴즈(' + getSeedQuizzes().length + '문제)가 등록되어 있습니다.');
  }

  const rows = toAdd.map((q) => [
    q.quizId,
    q.category,
    q.question,
    JSON.stringify(q.options),
    q.correctIndex,
    q.explanation,
    q.rewardCoins,
    true,
    now,
  ]);
  const startRow = sheet.getLastRow() + 1;
  const headers = HEADERS.Quizzes;
  const range = sheet.getRange(startRow, 1, rows.length, headers.length);
  const formats = headers.map((h) => (NUMERIC_OR_BOOL_COLUMNS[h] ? 'General' : '@'));
  range.setNumberFormats(rows.map(() => formats));
  range.setValues(rows);
  delete REQUEST_CACHE[SHEET_NAMES.QUIZZES];

  return notifyUser(
    '신규 기본 퀴즈 ' +
      toAdd.length +
      '문제를 추가했습니다! (현재 총 ' +
      (existing.length + toAdd.length) +
      '문제)'
  );
}

function fillMissingProductIds() {
  const sheet = getSheet(SHEET_NAMES.PRODUCTS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return notifyUser('Products 시트에 등록된 상품 행이 없습니다.');
  }

  const headers = HEADERS.Products;
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const idIdx = headers.indexOf('productId');
  const nameIdx = headers.indexOf('name');
  const activeIdx = headers.indexOf('isActive');
  const createdIdx = headers.indexOf('createdAt');
  const now = nowIso();
  let updatedCount = 0;

  for (let r = 0; r < values.length; r += 1) {
    const row = values[r];
    const hasName = String(row[nameIdx] || '').trim() !== '';
    if (!hasName) continue;

    let changed = false;
    if (!String(row[idIdx] || '').trim()) {
      row[idIdx] = 'prd_' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
      changed = true;
    }
    if (row[activeIdx] === '' || row[activeIdx] === null || row[activeIdx] === undefined) {
      row[activeIdx] = true;
      changed = true;
    }
    if (!String(row[createdIdx] || '').trim()) {
      row[createdIdx] = now;
      changed = true;
    }
    if (changed) {
      updatedCount += 1;
    }
  }

  if (updatedCount > 0) {
    sheet.getRange(2, 1, values.length, headers.length).setValues(values);
  }
  return notifyUser('총 ' + updatedCount + '개 상품의 ID/활성상태를 자동으로 채웠습니다.');
}

function resetAdminPin() {
  const props = PropertiesService.getScriptProperties();
  const salt = makeId('adm');
  props.setProperty('ADMIN_PIN_SALT', salt);
  props.setProperty('ADMIN_PIN_HASH', hashPin(DEFAULT_ADMIN_PIN, salt));
  clearFailures('admin');
  return notifyUser('관리자 PIN 번호를 0301로 초기화했습니다.');
}

function notifyUser(message) {
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (e) {
    // Apps Script 에디터 직접 실행 시 UI 알림이 없으면 로그로만 반환
  }
  return message;
}

// ============================================================================
// 초기 시트 생성 및 시드 데이터 (Apps Script 에디터에서 1회 실행)
// ============================================================================

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  Object.keys(HEADERS).forEach((sheetName) => {
    let sheet = ss.getSheetByName(sheetName);
    const cols = HEADERS[sheetName];
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
      sheet.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#F3EDE2');
      sheet.setFrozenRows(1);
    }
    applyTextFormats(sheet, sheetName);
  });

  // 기본 관리자 PIN('0000') 초기화 (이미 설정되어 있으면 덮어쓰지 않음)
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_PIN_HASH')) {
    const salt = makeId('adm');
    props.setProperty('ADMIN_PIN_SALT', salt);
    props.setProperty('ADMIN_PIN_HASH', hashPin(DEFAULT_ADMIN_PIN, salt));
  }

  // 기본 퀴즈 시드 입력
  const quizSheet = ss.getSheetByName(SHEET_NAMES.QUIZZES);
  if (quizSheet.getLastRow() <= 1) {
    const now = nowIso();
    const seedQuizzes = getSeedQuizzes().map((q) => [
      q.quizId,
      q.category,
      q.question,
      JSON.stringify(q.options),
      q.correctIndex,
      q.explanation,
      q.rewardCoins,
      true,
      now,
    ]);
    quizSheet.getRange(2, 1, seedQuizzes.length, HEADERS.Quizzes.length).setValues(seedQuizzes);
  }

  // 기본 이벤트 시드 입력
  const eventSheet = ss.getSheetByName(SHEET_NAMES.EVENTS);
  if (eventSheet.getLastRow() <= 1) {
    const now = nowIso();
    const seedEvents = getSeedEvents().map((ev) => [
      ev.eventId,
      ev.title,
      ev.description,
      ev.type,
      ev.question,
      JSON.stringify(ev.options),
      ev.correctIndex,
      ev.secretCode,
      ev.rewardCoins,
      ev.maxParticipants,
      true,
      '',
      '',
      now,
    ]);
    eventSheet.getRange(2, 1, seedEvents.length, HEADERS.Events.length).setValues(seedEvents);
  }

  // 기본 공예품 시드 입력
  const productSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
  if (productSheet.getLastRow() <= 1) {
    const now = nowIso();
    const seedProducts = getSeedProducts().map((p) => [
      p.productId,
      p.name,
      p.creatorName,
      p.description,
      p.priceCoins,
      p.stock,
      p.imageUrl,
      p.category,
      true,
      now,
    ]);
    productSheet.getRange(2, 1, seedProducts.length, HEADERS.Products.length).setValues(seedProducts);
  }

  return '사.사 (사람을 사랑하자) 시트 및 기본 데이터 초기화가 완료되었습니다!';
}

// ============================================================================
// 인증 핸들러
// ============================================================================

function handleRegisterOrLogin(payload) {
  const mode = payload.mode === 'register' ? 'register' : 'login';
  const name = String(payload.name || '').trim();
  const department = String(payload.department || '').trim();
  const pin = String(payload.pin || '').trim();

  if (!name) throw new Error('선생님 성함을 입력해 주세요.');
  if (!/^\d{4}$/.test(pin)) throw new Error('PIN 번호는 숫자 4자리로 입력해 주세요.');

  const users = readObjects(SHEET_NAMES.USERS);
  const sameNameUsers = users.filter((u) => String(u.name).trim() === name);

  if (mode === 'register') {
    if (!department) {
      throw new Error('담당/소속(예: 3학년 2반, 보건실)을 입력해 주세요. (동명이인 구분에 사용됩니다)');
    }
    const duplicate = sameNameUsers.find(
      (u) => String(u.department || '').trim() === department
    );
    if (duplicate) {
      throw new Error('이미 등록된 성함과 소속입니다. 로그인 탭에서 PIN 번호로 접속해 주세요.');
    }
    const salt = makeId('slt');
    const now = nowIso();
    const newUser = {
      userId: makeId('usr'),
      name,
      department,
      pinHash: hashPin(pin, salt),
      pinSalt: salt,
      coins: 0,
      role: 'teacher',
      createdAt: now,
      lastLoginAt: now,
    };
    appendObject(SHEET_NAMES.USERS, newUser);
    const token = createSession(newUser.userId, 'teacher');
    return { token, user: sanitizeUser(newUser) };
  }

  if (sameNameUsers.length === 0) {
    throw new Error('등록되지 않은 성함입니다. [처음 오셨나요?] 탭에서 먼저 등록해 주세요.');
  }

  let existing = null;
  if (department) {
    existing = sameNameUsers.find((u) => String(u.department || '').trim() === department) || null;
    if (!existing) {
      throw new Error('입력하신 성함과 소속이 일치하는 계정을 찾을 수 없습니다.');
    }
  } else if (sameNameUsers.length > 1) {
    throw new Error('동명이인 선생님이 계십니다. 담당/소속을 함께 입력해 로그인해 주세요.');
  } else {
    existing = sameNameUsers[0];
  }
  const failKey = 'login:' + existing.userId;
  assertNotLocked(failKey);
  if (hashPin(pin, existing.pinSalt) !== existing.pinHash) {
    recordFailure(failKey, 'PIN 번호가 일치하지 않습니다.');
  }
  clearFailures(failKey);
  updateObjectById(SHEET_NAMES.USERS, 'userId', existing.userId, { lastLoginAt: nowIso() });
  const token = createSession(existing.userId, 'teacher');
  return { token, user: sanitizeUser(existing) };
}

function handleAdminLogin(payload) {
  const pin = String(payload.pin || '').trim();
  if (!/^\d{4}$/.test(pin)) throw new Error('관리자 PIN 4자리를 입력해 주세요.');

  assertNotLocked('admin');
  const { salt, savedHash } = getAdminPinRecord();
  if (hashPin(pin, salt) !== savedHash) {
    recordFailure('admin', '관리자 PIN 번호가 올바르지 않습니다.');
  }
  clearFailures('admin');

  const token = createSession('ADMIN', 'admin');
  return {
    token,
    user: buildAdminUser(nowIso()),
  };
}

function buildAdminUser(createdAt) {
  return {
    userId: 'ADMIN',
    name: '담당 교사',
    department: '관리자',
    coins: 0,
    role: 'admin',
    createdAt,
  };
}

function getAdminPinRecord() {
  const props = PropertiesService.getScriptProperties();
  let salt = props.getProperty('ADMIN_PIN_SALT');
  let savedHash = props.getProperty('ADMIN_PIN_HASH');
  if (!salt || !savedHash) {
    salt = makeId('adm');
    savedHash = hashPin(DEFAULT_ADMIN_PIN, salt);
    props.setProperty('ADMIN_PIN_SALT', salt);
    props.setProperty('ADMIN_PIN_HASH', savedHash);
  }
  return { salt, savedHash };
}

function isAdminPinDefault() {
  const { salt, savedHash } = getAdminPinRecord();
  return hashPin(DEFAULT_ADMIN_PIN, salt) === savedHash;
}

function handleAuthMe(session) {
  if (session.role === 'admin') {
    return { user: buildAdminUser(session.createdAt) };
  }
  const user = findUserById(session.userId);
  if (!user) throw new Error('사용자 정보를 찾을 수 없습니다.');
  return { user: sanitizeUser(user) };
}

function handleChangePin(userId, payload) {
  const currentPin = String(payload.currentPin || '').trim();
  const newPin = String(payload.newPin || '').trim();
  if (!/^\d{4}$/.test(newPin)) throw new Error('새 PIN 번호는 숫자 4자리여야 합니다.');

  const user = findUserById(userId);
  if (!user) throw new Error('사용자를 찾을 수 없습니다.');
  const failKey = 'login:' + userId;
  assertNotLocked(failKey);
  if (hashPin(currentPin, user.pinSalt) !== user.pinHash) {
    recordFailure(failKey, '현재 PIN 번호가 일치하지 않습니다.');
  }
  clearFailures(failKey);
  const newSalt = makeId('slt');
  updateObjectById(SHEET_NAMES.USERS, 'userId', userId, {
    pinSalt: newSalt,
    pinHash: hashPin(newPin, newSalt),
  });
  return { updated: true };
}

function handleLogout(token) {
  if (token) {
    deleteObjectById(SHEET_NAMES.SESSIONS, 'token', token);
  }
  return { loggedOut: true };
}

// ============================================================================
// 퀴즈 (1일 3문제) & 이벤트 핸들러
// ============================================================================

function handleQuizGetDaily(userId) {
  const dateKey = getKstDateKey();
  const allQuizzes = readObjects(SHEET_NAMES.QUIZZES);
  const quizMap = {};
  allQuizzes.forEach((q) => {
    quizMap[q.quizId] = q;
  });

  const userLogs = readObjects(SHEET_NAMES.QUIZ_LOGS).filter((l) => l.userId === userId);
  const todayLogs = userLogs.filter((l) => isLogFromKstDate(l, dateKey));

  const picked = pickCurrentQuiz(userId, dateKey, allQuizzes, userLogs, todayLogs);
  const currentQuiz = picked ? toPublicQuiz(picked, dateKey) : null;

  const todayHistory = todayLogs.map((l) => {
    const q = quizMap[l.quizId];
    return {
      logId: l.logId,
      quizId: l.quizId,
      question: q ? q.question : '(삭제된 문제)',
      options: q ? parseJsonArray(q.optionsJson) : [],
      selectedIndex: Number(l.selectedIndex),
      correctIndex: q ? Number(q.correctIndex) : 0,
      explanation: q ? q.explanation : '',
      isCorrect: toBool(l.isCorrect),
      earnedCoins: Number(l.earnedCoins || 0),
      answeredAt: l.answeredAt,
    };
  });

  return {
    dateKey,
    dailyLimit: DAILY_QUIZ_LIMIT,
    answeredCount: todayLogs.length,
    remainingCount: Math.max(0, DAILY_QUIZ_LIMIT - todayLogs.length),
    todayEarnedCoins: todayLogs.reduce((sum, l) => sum + Number(l.earnedCoins || 0), 0),
    currentQuiz,
    todayHistory,
  };
}

// 서버가 오늘 해당 선생님에게 출제할 문제를 결정적으로 선택 (조회·제출 양쪽에서 동일하게 사용)
function pickCurrentQuiz(userId, dateKey, allQuizzes, userLogs, todayLogs) {
  if (todayLogs.length >= DAILY_QUIZ_LIMIT) return null;
  const activeQuizzes = allQuizzes.filter((q) => toBool(q.isActive));
  if (activeQuizzes.length === 0) return null;

  const answeredTodayIds = new Set(todayLogs.map((l) => l.quizId));
  const answeredEverIds = new Set(userLogs.map((l) => l.quizId));
  const unseen = activeQuizzes.filter((q) => !answeredEverIds.has(q.quizId));
  const notToday = activeQuizzes.filter((q) => !answeredTodayIds.has(q.quizId));
  const pool = unseen.length > 0 ? unseen : notToday;
  if (pool.length === 0) return null;

  const seed = hashNumber(userId + ':' + dateKey + ':' + todayLogs.length);
  return pool[seed % pool.length];
}

function handleQuizSubmit(userId, payload) {
  const quizId = String(payload.quizId || '');
  const selectedIndex = Number(payload.selectedIndex);
  if (!quizId || Number.isNaN(selectedIndex)) {
    throw new Error('답안을 선택해 주세요.');
  }

  const dateKey = getKstDateKey();
  const userLogs = readObjects(SHEET_NAMES.QUIZ_LOGS).filter((l) => l.userId === userId);
  const todayLogs = userLogs.filter((l) => isLogFromKstDate(l, dateKey));

  if (todayLogs.length >= DAILY_QUIZ_LIMIT) {
    throw new Error('오늘의 3문제를 이미 모두 풀었습니다. 내일 다시 도전해 주세요!');
  }
  if (todayLogs.some((l) => l.quizId === quizId)) {
    throw new Error('오늘 이미 제출한 문제입니다.');
  }

  const allQuizzes = readObjects(SHEET_NAMES.QUIZZES);
  const expected = pickCurrentQuiz(userId, dateKey, allQuizzes, userLogs, todayLogs);
  if (!expected || expected.quizId !== quizId) {
    throw new Error('문제 목록이 변경되었습니다. 화면을 새로고침한 뒤 다시 풀어 주세요.');
  }
  const quiz = expected;
  const options = parseJsonArray(quiz.optionsJson);
  if (selectedIndex < 0 || selectedIndex >= options.length || Math.floor(selectedIndex) !== selectedIndex) {
    throw new Error('올바른 보기를 선택해 주세요.');
  }

  const correctIndex = Number(quiz.correctIndex);
  const isCorrect = selectedIndex === correctIndex;
  const isBonusEvent = isDoubleCoinDate(dateKey);
  const rewardCoins = calculateQuizRewardCoins(quiz.rewardCoins, dateKey);
  const earnedCoins = isCorrect ? rewardCoins : 0;

  const user = findUserById(userId);
  if (!user) throw new Error('사용자를 찾을 수 없습니다.');

  const logId = makeId('qlg');
  appendObject(SHEET_NAMES.QUIZ_LOGS, {
    logId,
    userId,
    quizId,
    dateKey,
    selectedIndex,
    isCorrect,
    earnedCoins,
    answeredAt: nowIso(),
  });

  let newBalance = Number(user.coins || 0);
  if (earnedCoins > 0) {
    const memo = isBonusEvent ? '오늘의 퀴즈 정답 적립 (보너스 이벤트!)' : '오늘의 퀴즈 정답 적립';
    newBalance = adjustUserCoins(userId, earnedCoins, 'QUIZ_REWARD', logId, memo);
  }

  const nextState = handleQuizGetDaily(userId);
  return {
    isCorrect,
    correctIndex,
    explanation: quiz.explanation,
    earnedCoins,
    newBalance,
    daily: nextState,
  };
}

function handleEventList(userId) {
  const events = readObjects(SHEET_NAMES.EVENTS).filter((e) => toBool(e.isActive));
  const logs = readObjects(SHEET_NAMES.EVENT_LOGS);
  const nowMs = Date.now();

  return events
    .filter((ev) => isEventInPeriod(ev, nowMs))
    .map((ev) => {
      const evLogs = logs.filter((l) => l.eventId === ev.eventId);
      const myLog = evLogs.find((l) => l.userId === userId);
      const maxP = Number(ev.maxParticipants || 0);
      const autoReward =
        ev.type === 'TEXT' ? String(ev.secretCode || '').trim().toUpperCase() === 'AUTO' : true;
      const myEarned = myLog ? Number(myLog.earnedCoins || 0) : 0;
      const myCorrect = myLog ? toBool(myLog.isCorrect) : false;
      return {
        eventId: ev.eventId,
        title: ev.title,
        description: ev.description,
        type: ev.type,
        question: ev.question || '',
        options: parseJsonArray(ev.optionsJson),
        rewardCoins: Number(ev.rewardCoins || 0),
        maxParticipants: maxP,
        participantCount: evLogs.length,
        isFull: maxP > 0 && evLogs.length >= maxP,
        participated: !!myLog,
        earnedCoins: myEarned,
        isCorrect: myCorrect,
        autoReward,
        answerText: myLog ? String(myLog.answerText || '') : '',
        pendingApproval: ev.type === 'TEXT' && !!myLog && !myCorrect && myEarned === 0,
      };
    });
}

function isEventInPeriod(ev, nowMs) {
  const startMs = ev.startsAt ? new Date(ev.startsAt).getTime() : NaN;
  const endMs = ev.endsAt ? new Date(ev.endsAt).getTime() : NaN;
  if (!Number.isNaN(startMs) && startMs > nowMs) return false;
  if (!Number.isNaN(endMs) && endMs < nowMs) return false;
  return true;
}

function handleEventParticipate(userId, payload) {
  const eventId = String(payload.eventId || '');
  const ev = readObjects(SHEET_NAMES.EVENTS).find((e) => e.eventId === eventId && toBool(e.isActive));
  if (!ev) throw new Error('진행 중인 이벤트를 찾을 수 없습니다.');
  if (!isEventInPeriod(ev, Date.now())) throw new Error('이벤트 참여 기간이 아닙니다.');

  const logs = readObjects(SHEET_NAMES.EVENT_LOGS).filter((l) => l.eventId === eventId);
  if (logs.some((l) => l.userId === userId)) {
    throw new Error('이미 참여한 이벤트입니다.');
  }
  const maxP = Number(ev.maxParticipants || 0);
  if (maxP > 0 && logs.length >= maxP) {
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
    const autoReward = String(ev.secretCode || '').trim().toUpperCase() === 'AUTO';
    if (autoReward) {
      isCorrect = true;
      earnedCoins = Number(ev.rewardCoins || 0);
    } else {
      isCorrect = false;
      earnedCoins = 0;
      pendingApproval = true;
    }
  } else if (ev.type === 'CODE') {
    const codeInput = String(payload.secretCode || '').trim().toLowerCase();
    const answerCode = String(ev.secretCode || '').trim().toLowerCase();
    if (!codeInput) throw new Error('이벤트 코드를 입력해 주세요.');
    const failKey = 'evcode:' + eventId + ':' + userId;
    assertNotLocked(failKey, EVENT_CODE_MAX_FAILURES);
    isCorrect = codeInput === answerCode;
    if (!isCorrect) {
      recordFailure(failKey, '이벤트 코드가 일치하지 않습니다. 다시 확인해 주세요.', EVENT_CODE_MAX_FAILURES);
    }
    clearFailures(failKey);
    answerText = String(payload.secretCode || '').trim();
    earnedCoins = isCorrect ? Number(ev.rewardCoins || 0) : 0;
  } else {
    const selectedIndex = Number(payload.selectedIndex);
    const optionCount = parseJsonArray(ev.optionsJson).length;
    if (
      payload.selectedIndex === undefined ||
      payload.selectedIndex === null ||
      Number.isNaN(selectedIndex) ||
      selectedIndex < 0 ||
      selectedIndex >= optionCount
    ) {
      throw new Error('보기를 선택해 주세요.');
    }
    isCorrect = selectedIndex === Number(ev.correctIndex);
    earnedCoins = isCorrect ? Number(ev.rewardCoins || 0) : 0;
  }

  const logId = makeId('elg');
  appendObject(SHEET_NAMES.EVENT_LOGS, {
    logId,
    eventId,
    userId,
    isCorrect,
    earnedCoins,
    participatedAt: nowIso(),
    answerText,
  });

  const user = findUserById(userId);
  let newBalance = Number(user ? user.coins : 0);
  if (earnedCoins > 0) {
    newBalance = adjustUserCoins(userId, earnedCoins, 'EVENT_REWARD', logId, '깜짝 이벤트: ' + ev.title);
  }

  const message = pendingApproval
    ? '참여가 접수되었습니다! 담당 교사 확인 후 코인이 지급됩니다.'
    : isCorrect
      ? '축하합니다! 이벤트 보너스 코인이 지급되었습니다.'
      : '아쉽지만 오답입니다. 다음 이벤트를 노려보세요!';

  return {
    isCorrect,
    earnedCoins,
    newBalance,
    message,
    pendingApproval,
  };
}

// ============================================================================
// 공예품 & QR 결제 핸들러
// ============================================================================

function handleProductList() {
  return readObjects(SHEET_NAMES.PRODUCTS).map((p) => ({
    productId: p.productId,
    name: p.name,
    creatorName: p.creatorName,
    description: p.description,
    priceCoins: Number(p.priceCoins || 0),
    stock: Number(p.stock || 0),
    imageUrl: p.imageUrl || '',
    category: p.category || '기타',
    isActive: toBool(p.isActive),
    createdAt: p.createdAt,
  }));
}

function assertMarketOpenToday() {
  const mmdd = getKstDateKey().slice(5);
  if (mmdd !== MARKET_OPEN_MMDD) {
    throw new Error('공예품 구매는 12월 23일(수) 현장 마켓 당일에만 가능합니다.');
  }
}

function handlePayCreateToken(userId) {
  assertMarketOpenToday();
  const user = findUserById(userId);
  if (!user) throw new Error('사용자를 찾을 수 없습니다.');

  const payToken = 'PTK_' + makeId('').replace(/_/g, '') + Math.floor(1000 + Math.random() * 9000);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PAY_TOKEN_TTL_MS).toISOString();

  appendObject(SHEET_NAMES.PAY_TOKENS, {
    payToken,
    userId,
    expiresAt,
    usedAt: '',
    createdAt: now.toISOString(),
  });

  return {
    payToken,
    expiresAt,
    userCoins: Number(user.coins || 0),
  };
}

function handlePayLookupToken(payload) {
  const payToken = String(payload.payToken || '').trim();
  const tokenRow = validatePayToken(payToken);
  const user = findUserById(tokenRow.userId);
  if (!user) throw new Error('선생님 계정을 찾을 수 없습니다.');

  return {
    payToken,
    expiresAt: tokenRow.expiresAt,
    teacher: sanitizeUser(user),
  };
}

function handlePayByProductQr(userId, payload) {
  assertMarketOpenToday();
  const productId = String(payload.productId || '').trim();
  const quantity = Math.max(1, Math.floor(Number(payload.quantity || 1)));

  const user = findUserById(userId);
  if (!user) throw new Error('선생님 계정을 찾을 수 없습니다.');

  const product = readObjects(SHEET_NAMES.PRODUCTS).find((p) => p.productId === productId);
  if (!product || !toBool(product.isActive)) {
    throw new Error('판매 중인 공예품이 아닙니다.');
  }

  const stock = Number(product.stock || 0);
  if (stock < quantity) {
    throw new Error('재고가 부족합니다. (남은 수량: ' + stock + '개)');
  }

  const totalCoins = Number(product.priceCoins || 0) * quantity;
  const currentCoins = Number(user.coins || 0);
  if (currentCoins < totalCoins) {
    throw new Error('코인이 부족합니다. (보유: ' + currentCoins + 'C / 필요: ' + totalCoins + 'C)');
  }

  const orderId = makeId('ord');
  const now = nowIso();

  // 코인 차감을 먼저 수행한 뒤 재고 차감 (실패 시 코인 롤백)
  const newBalance = adjustUserCoins(
    userId,
    -totalCoins,
    'PURCHASE',
    orderId,
    product.name + ' ' + quantity + '개 구매 (상품 QR)'
  );

  try {
    const updated = updateObjectById(SHEET_NAMES.PRODUCTS, 'productId', productId, {
      stock: stock - quantity,
    });
    if (!updated) throw new Error('상품 재고 업데이트에 실패했습니다.');
  } catch (err) {
    adjustUserCoins(userId, totalCoins, 'ADMIN_ADJUST', orderId, '결제 오류 자동 환불: ' + product.name);
    throw err;
  }

  const order = {
    orderId,
    userId,
    userName: user.name,
    productId,
    productName: product.name,
    quantity,
    totalCoins,
    paymentMethod: 'PRODUCT_QR',
    processedBy: user.name,
    createdAt: now,
  };
  appendObject(SHEET_NAMES.ORDERS, order);

  return {
    orders: [order],
    totalCoins,
    newBalance,
    buyerName: user.name,
  };
}

function handlePayByPosQr(payload) {
  assertMarketOpenToday();
  const payToken = String(payload.payToken || '').trim();
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) throw new Error('결제할 공예품을 1개 이상 선택해 주세요.');

  const tokenRow = validatePayToken(payToken);
  const user = findUserById(tokenRow.userId);
  if (!user) throw new Error('선생님 계정을 찾을 수 없습니다.');

  const products = readObjects(SHEET_NAMES.PRODUCTS);
  const productMap = {};
  products.forEach((p) => {
    productMap[p.productId] = p;
  });

  // 동일 상품이 여러 줄로 들어와도 수량을 합산해 재고 초과 판매를 방지
  const qtyByProduct = {};
  items.forEach((item) => {
    const pid = String(item.productId || '').trim();
    if (!pid) return;
    const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
    qtyByProduct[pid] = (qtyByProduct[pid] || 0) + qty;
  });

  const mergedProductIds = Object.keys(qtyByProduct);
  if (mergedProductIds.length === 0) throw new Error('결제할 공예품을 1개 이상 선택해 주세요.');

  let totalCoins = 0;
  const resolvedItems = mergedProductIds.map((pid) => {
    const qty = qtyByProduct[pid];
    const prod = productMap[pid];
    if (!prod || !toBool(prod.isActive)) {
      throw new Error('선택한 상품 중 판매 중지된 상품이 있습니다.');
    }
    const stock = Number(prod.stock || 0);
    if (stock < qty) {
      throw new Error(prod.name + '의 재고가 부족합니다. (남은 수량: ' + stock + '개)');
    }
    const lineCoins = Number(prod.priceCoins || 0) * qty;
    totalCoins += lineCoins;
    return { prod, qty, lineCoins };
  });

  const currentCoins = Number(user.coins || 0);
  if (currentCoins < totalCoins) {
    throw new Error('선생님 보유 코인이 부족합니다. (보유: ' + currentCoins + 'C / 필요: ' + totalCoins + 'C)');
  }

  // 모두 검증 통과 후 차감 처리
  const now = nowIso();
  const orders = [];
  let latestBalance = currentCoins;

  resolvedItems.forEach(({ prod, qty, lineCoins }) => {
    const freshProd = readObjects(SHEET_NAMES.PRODUCTS).find((p) => p.productId === prod.productId);
    updateObjectById(SHEET_NAMES.PRODUCTS, 'productId', prod.productId, {
      stock: Number(freshProd.stock || 0) - qty,
    });
    const orderId = makeId('ord');
    latestBalance = adjustUserCoins(
      user.userId,
      -lineCoins,
      'PURCHASE',
      orderId,
      prod.name + ' ' + qty + '개 구매 (교실 POS)'
    );
    const order = {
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
    appendObject(SHEET_NAMES.ORDERS, order);
    orders.push(order);
  });

  // 결제 토큰 1회용 소멸 처리
  updateObjectById(SHEET_NAMES.PAY_TOKENS, 'payToken', payToken, { usedAt: now });

  return {
    orders,
    totalCoins,
    newBalance: latestBalance,
    buyerName: user.name,
  };
}

function handleUserHistory(userId) {
  const orders = readObjects(SHEET_NAMES.ORDERS)
    .filter((o) => o.userId === userId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const ledger = readObjects(SHEET_NAMES.COIN_LEDGER)
    .filter((l) => l.userId === userId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return { orders, ledger };
}

// ============================================================================
// 관리자 핸들러
// ============================================================================

function handleAdminDashboard() {
  const users = readObjects(SHEET_NAMES.USERS);
  const quizLogs = readObjects(SHEET_NAMES.QUIZ_LOGS);
  const orders = readObjects(SHEET_NAMES.ORDERS);
  const products = readObjects(SHEET_NAMES.PRODUCTS);
  const dateKey = getKstDateKey();

  const todayLogs = quizLogs.filter((l) => isLogFromKstDate(l, dateKey));
  const todayCorrect = todayLogs.filter((l) => toBool(l.isCorrect)).length;
  const totalCirculatingCoins = users.reduce((s, u) => s + Number(u.coins || 0), 0);
  const totalSpentCoins = orders.reduce((s, o) => s + Number(o.totalCoins || 0), 0);

  return {
    teacherCount: users.length,
    todayQuizParticipants: new Set(todayLogs.map((l) => l.userId)).size,
    todayQuizAnswers: todayLogs.length,
    todayCorrectRate: todayLogs.length > 0 ? Math.round((todayCorrect / todayLogs.length) * 100) : 0,
    totalCirculatingCoins,
    totalOrders: orders.length,
    totalSpentCoins,
    activeProductCount: products.filter((p) => toBool(p.isActive) && Number(p.stock || 0) > 0).length,
    recentOrders: orders
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 10),
  };
}

function handleAdminUsers() {
  const users = readObjects(SHEET_NAMES.USERS);
  const orders = readObjects(SHEET_NAMES.ORDERS);
  const quizLogs = readObjects(SHEET_NAMES.QUIZ_LOGS);

  return users
    .map((u) => {
      const uOrders = orders.filter((o) => o.userId === u.userId);
      const uQuizzes = quizLogs.filter((l) => l.userId === u.userId);
      return {
        ...sanitizeUser(u),
        lastLoginAt: u.lastLoginAt,
        orderCount: uOrders.length,
        quizCount: uQuizzes.length,
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function handleAdminAdjustCoins(payload) {
  const userId = String(payload.userId || '');
  const delta = Math.round(Number(payload.delta || 0));
  const memo = String(payload.memo || '관리자 코인 조정').trim();
  if (!userId || delta === 0) throw new Error('대상과 변경할 코인을 입력해 주세요.');

  const newBalance = adjustUserCoins(userId, delta, 'ADMIN_ADJUST', makeId('adj'), memo);
  return { userId, newBalance };
}

function handleAdminProductSave(payload) {
  const isNew = !payload.productId;
  const productId = isNew ? makeId('prd') : String(payload.productId);
  const record = {
    productId,
    name: String(payload.name || '').trim(),
    creatorName: String(payload.creatorName || '').trim(),
    description: String(payload.description || '').trim(),
    priceCoins: Math.max(1, Math.round(Number(payload.priceCoins || 10))),
    stock: Math.max(0, Math.round(Number(payload.stock || 0))),
    imageUrl: String(payload.imageUrl || ''),
    category: String(payload.category || '공예품').trim(),
    isActive: payload.isActive !== false,
    createdAt: payload.createdAt || nowIso(),
  };

  if (!record.name) throw new Error('공예품 이름을 입력해 주세요.');
  if (record.imageUrl.length > MAX_IMAGE_URL_LENGTH) {
    throw new Error('이미지 용량이 너무 큽니다. 더 작은 이미지를 선택해 주세요.');
  }

  if (isNew) {
    appendObject(SHEET_NAMES.PRODUCTS, record);
  } else {
    updateObjectById(SHEET_NAMES.PRODUCTS, 'productId', productId, record);
  }
  return record;
}

function handleAdminProductDelete(payload) {
  const productId = String(payload.productId || '');
  deleteObjectById(SHEET_NAMES.PRODUCTS, 'productId', productId);
  return { deleted: true };
}

function handleAdminQuizzesList() {
  return readObjects(SHEET_NAMES.QUIZZES).map((q) => ({
    quizId: q.quizId,
    category: q.category,
    question: q.question,
    options: parseJsonArray(q.optionsJson),
    correctIndex: Number(q.correctIndex),
    explanation: q.explanation,
    rewardCoins: Number(q.rewardCoins || 10),
    isActive: toBool(q.isActive),
    createdAt: q.createdAt,
  }));
}

function handleAdminQuizSave(payload) {
  const isNew = !payload.quizId;
  const quizId = isNew ? makeId('qiz') : String(payload.quizId);
  const options = Array.isArray(payload.options) ? payload.options.map((s) => String(s).trim()).filter(Boolean) : [];
  if (!payload.question || options.length < 2) {
    throw new Error('문제 내용과 보기 2개 이상을 입력해 주세요.');
  }

  const record = {
    quizId,
    category: String(payload.category || '인식개선').trim(),
    question: String(payload.question || '').trim(),
    optionsJson: JSON.stringify(options),
    correctIndex: Math.min(options.length - 1, Math.max(0, Number(payload.correctIndex || 0))),
    explanation: String(payload.explanation || '').trim(),
    rewardCoins: Math.max(1, Math.round(Number(payload.rewardCoins || 10))),
    isActive: payload.isActive !== false,
    createdAt: payload.createdAt || nowIso(),
  };

  if (isNew) {
    appendObject(SHEET_NAMES.QUIZZES, record);
  } else {
    updateObjectById(SHEET_NAMES.QUIZZES, 'quizId', quizId, record);
  }
  return {
    ...record,
    options,
  };
}

function handleAdminQuizDelete(payload) {
  deleteObjectById(SHEET_NAMES.QUIZZES, 'quizId', String(payload.quizId || ''));
  return { deleted: true };
}

function handleAdminEventsList() {
  const logs = readObjects(SHEET_NAMES.EVENT_LOGS);
  return readObjects(SHEET_NAMES.EVENTS).map((e) => {
    const evLogs = logs.filter((l) => l.eventId === e.eventId);
    const pendingCount =
      e.type === 'TEXT'
        ? evLogs.filter((l) => !toBool(l.isCorrect) && Number(l.earnedCoins || 0) === 0).length
        : 0;
    return {
      eventId: e.eventId,
      title: e.title,
      description: e.description,
      type: e.type,
      question: e.question,
      options: parseJsonArray(e.optionsJson),
      correctIndex: Number(e.correctIndex || 0),
      secretCode: e.secretCode || '',
      rewardCoins: Number(e.rewardCoins || 0),
      maxParticipants: Number(e.maxParticipants || 0),
      participantCount: evLogs.length,
      pendingCount,
      isActive: toBool(e.isActive),
      startsAt: e.startsAt || '',
      endsAt: e.endsAt || '',
      createdAt: e.createdAt,
    };
  });
}

function handleAdminEventSave(payload) {
  const isNew = !payload.eventId;
  const eventId = isNew ? makeId('evt') : String(payload.eventId);
  const type = payload.type === 'CODE' ? 'CODE' : payload.type === 'TEXT' ? 'TEXT' : 'QUIZ';
  const options = Array.isArray(payload.options) ? payload.options.map((s) => String(s).trim()).filter(Boolean) : [];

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

  const record = {
    eventId,
    title: String(payload.title || '').trim(),
    description: String(payload.description || '').trim(),
    type,
    question: String(payload.question || '').trim(),
    optionsJson: JSON.stringify(options),
    correctIndex:
      type === 'QUIZ' ? Math.min(options.length - 1, Math.max(0, Number(payload.correctIndex || 0))) : 0,
    secretCode: secretCodeValue,
    rewardCoins: Math.max(1, Math.round(Number(payload.rewardCoins || 20))),
    maxParticipants: Math.max(0, Math.round(Number(payload.maxParticipants || 0))),
    isActive: payload.isActive !== false,
    startsAt: payload.startsAt || '',
    endsAt: payload.endsAt || '',
    createdAt: payload.createdAt || nowIso(),
  };

  if (isNew) {
    appendObject(SHEET_NAMES.EVENTS, record);
  } else {
    updateObjectById(SHEET_NAMES.EVENTS, 'eventId', eventId, record);
  }
  return { ...record, options };
}

function handleAdminEventDelete(payload) {
  deleteObjectById(SHEET_NAMES.EVENTS, 'eventId', String(payload.eventId || ''));
  return { deleted: true };
}

function handleAdminEventSubmissions(payload) {
  const eventId = String(payload.eventId || '').trim();
  const logs = readObjects(SHEET_NAMES.EVENT_LOGS).filter((l) => l.eventId === eventId);
  const users = readObjects(SHEET_NAMES.USERS);
  const userMap = {};
  users.forEach((u) => {
    userMap[u.userId] = u;
  });

  return logs
    .map((l) => {
      const u = userMap[l.userId];
      return {
        logId: l.logId,
        eventId: l.eventId,
        userId: l.userId,
        userName: u ? u.name : '(알 수 없음)',
        department: u ? u.department || '' : '',
        answerText: String(l.answerText || ''),
        isCorrect: toBool(l.isCorrect),
        earnedCoins: Number(l.earnedCoins || 0),
        participatedAt: l.participatedAt,
      };
    })
    .sort((a, b) => String(b.participatedAt).localeCompare(String(a.participatedAt)));
}

function handleAdminEventApprove(payload) {
  const logId = String(payload.logId || '').trim();
  const log = readObjects(SHEET_NAMES.EVENT_LOGS).find((l) => l.logId === logId);
  if (!log) throw new Error('참여 기록을 찾을 수 없습니다.');
  if (Number(log.earnedCoins || 0) > 0 || toBool(log.isCorrect)) {
    throw new Error('이미 코인이 지급된 참여 기록입니다.');
  }

  const ev = readObjects(SHEET_NAMES.EVENTS).find((e) => e.eventId === log.eventId);
  if (!ev) throw new Error('해당 이벤트를 찾을 수 없습니다.');

  const rewardCoins = Math.max(1, Number(ev.rewardCoins || 0));
  const newBalance = adjustUserCoins(
    log.userId,
    rewardCoins,
    'EVENT_REWARD',
    logId,
    '이벤트 승인 지급: ' + ev.title
  );

  updateObjectById(SHEET_NAMES.EVENT_LOGS, 'logId', logId, {
    isCorrect: true,
    earnedCoins: rewardCoins,
  });

  return { approved: true, earnedCoins: rewardCoins, newBalance };
}

function handleAdminOrders() {
  return readObjects(SHEET_NAMES.ORDERS).sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );
}

function handleAdminChangePin(payload) {
  const currentPin = String(payload.currentPin || '').trim();
  const newPin = String(payload.newPin || '').trim();
  if (!/^\d{4}$/.test(newPin)) throw new Error('새 관리자 PIN은 숫자 4자리여야 합니다.');

  const props = PropertiesService.getScriptProperties();
  const { salt, savedHash } = getAdminPinRecord();
  assertNotLocked('admin');
  if (hashPin(currentPin, salt) !== savedHash) {
    recordFailure('admin', '현재 관리자 PIN이 일치하지 않습니다.');
  }
  clearFailures('admin');
  const newSalt = makeId('adm');
  props.setProperty('ADMIN_PIN_SALT', newSalt);
  props.setProperty('ADMIN_PIN_HASH', hashPin(newPin, newSalt));
  return { updated: true };
}

// ============================================================================
// 내부 유틸리티 & 시트 헬퍼
// ============================================================================

function requireSession(token) {
  if (!token) throw new Error('로그인이 필요합니다.');
  const session = readObjects(SHEET_NAMES.SESSIONS).find((s) => s.token === token);
  if (!session) throw new Error('세션이 만료되었습니다. 다시 로그인해 주세요.');
  if (new Date(session.expiresAt).getTime() < Date.now()) {
    throw new Error('로그인 세션이 만료되었습니다. 다시 로그인해 주세요.');
  }
  return session;
}

function requireTeacherSession(token) {
  const session = requireSession(token);
  if (session.role !== 'teacher') throw new Error('선생님 계정으로 로그인해 주세요.');
  return session;
}

function requireAdminSession(token) {
  const session = requireSession(token);
  if (session.role !== 'admin') throw new Error('관리자 권한이 필요합니다.');
  return session;
}

function createSession(userId, role) {
  const token = 'SES_' + makeId('') + '_' + Math.floor(100000 + Math.random() * 900000);
  const now = new Date();
  const ttl = role === 'admin' ? ADMIN_SESSION_TTL_MS : SESSION_TTL_MS;
  appendObject(SHEET_NAMES.SESSIONS, {
    token,
    userId,
    role,
    expiresAt: new Date(now.getTime() + ttl).toISOString(),
    createdAt: now.toISOString(),
  });
  return token;
}

// ============================================================================
// 브루트포스(PIN/코드 대입) 방어 헬퍼 (CacheService)
// ============================================================================

function assertNotLocked(key, maxFailures) {
  const limit = maxFailures || LOGIN_MAX_FAILURES;
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('fail:' + key) || 0);
  if (count >= limit) {
    throw new Error('입력 오류가 반복되어 10분간 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.');
  }
}

function recordFailure(key, baseMessage, maxFailures) {
  const limit = maxFailures || LOGIN_MAX_FAILURES;
  const cache = CacheService.getScriptCache();
  const next = Number(cache.get('fail:' + key) || 0) + 1;
  cache.put('fail:' + key, String(next), LOGIN_LOCK_SECONDS);
  const remain = Math.max(0, limit - next);
  if (remain === 0) {
    throw new Error(baseMessage + ' (시도 횟수 초과로 10분간 제한됩니다)');
  }
  throw new Error(baseMessage + ' (남은 시도 ' + remain + '회)');
}

function clearFailures(key) {
  try {
    CacheService.getScriptCache().remove('fail:' + key);
  } catch (e) {
    // ignore cache clear errors
  }
}

function validatePayToken(payToken) {
  if (!payToken) throw new Error('유효하지 않은 결제 QR 코드입니다.');
  const tokenRow = readObjects(SHEET_NAMES.PAY_TOKENS).find((t) => t.payToken === payToken);
  if (!tokenRow) throw new Error('존재하지 않는 결제 QR 코드입니다.');
  if (tokenRow.usedAt) throw new Error('이미 사용 완료된 결제 QR 코드입니다. 새로 발급받아 주세요.');
  if (new Date(tokenRow.expiresAt).getTime() < Date.now()) {
    throw new Error('결제 QR 유효시간(5분)이 지났습니다. 새로 띄워 주세요.');
  }
  return tokenRow;
}

function adjustUserCoins(userId, delta, reasonType, refId, memo) {
  const user = findUserById(userId);
  if (!user) throw new Error('사용자를 찾을 수 없습니다.');
  const nextCoins = Number(user.coins || 0) + Number(delta);
  if (nextCoins < 0) {
    throw new Error('보유 코인이 부족하여 차감할 수 없습니다.');
  }
  updateObjectById(SHEET_NAMES.USERS, 'userId', userId, { coins: nextCoins });
  appendObject(SHEET_NAMES.COIN_LEDGER, {
    ledgerId: makeId('ldg'),
    userId,
    delta,
    balanceAfter: nextCoins,
    reasonType,
    refId,
    memo,
    createdAt: nowIso(),
  });
  return nextCoins;
}

function findUserById(userId) {
  return readObjects(SHEET_NAMES.USERS).find((u) => u.userId === userId) || null;
}

function sanitizeUser(u) {
  return {
    userId: u.userId,
    name: u.name,
    department: u.department,
    coins: Number(u.coins || 0),
    role: u.role || 'teacher',
    createdAt: u.createdAt,
  };
}

function isDoubleCoinDate(dateKey) {
  const key = String(dateKey || getKstDateKey());
  return key >= DOUBLE_COIN_START_DATE;
}

function calculateQuizRewardCoins(baseReward, dateKey) {
  const base = Number(baseReward || 10);
  if (!isDoubleCoinDate(dateKey)) return base;
  if (base <= 10) return 40;
  if (base <= 15) return 50;
  return base * 2;
}

function toPublicQuiz(q, dateKey) {
  return {
    quizId: q.quizId,
    category: q.category,
    question: q.question,
    options: parseJsonArray(q.optionsJson),
    rewardCoins: calculateQuizRewardCoins(q.rewardCoins, dateKey),
  };
}

function hashPin(pin, salt) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin);
  return bytes
    .map((b) => {
      const v = b < 0 ? b + 256 : b;
      return ('0' + v.toString(16)).slice(-2);
    })
    .join('');
}

function hashNumber(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function getKstDateKey() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
}

function nowIso() {
  return new Date().toISOString();
}

function makeId(prefix) {
  const raw = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  return prefix ? prefix + '_' + raw : raw;
}

function toBool(v) {
  return v === true || v === 'TRUE' || v === 'true' || v === 1;
}

function parseJsonArray(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

// ============================================================================
// 스프레드시트 CRUD 헬퍼
// ============================================================================

function getSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    setupSheets();
    sheet = ss.getSheetByName(name);
  }
  // 기존 시트에 신규 컬럼(예: EventLogs.answerText)이 없으면 헤더 자동 확장
  const expectedHeaders = HEADERS[name];
  if (sheet && expectedHeaders && sheet.getLastRow() >= 1 && sheet.getLastColumn() < expectedHeaders.length) {
    const startCol = sheet.getLastColumn() + 1;
    const missing = expectedHeaders.slice(startCol - 1);
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#F3EDE2');
    const maxRows = Math.max(sheet.getMaxRows(), 2);
    missing.forEach((h, i) => {
      if (!NUMERIC_OR_BOOL_COLUMNS[h]) {
        sheet.getRange(2, startCol + i, maxRows - 1, 1).setNumberFormat('@');
      }
    });
  }
  return sheet;
}

function getSpreadsheetTz() {
  if (!SPREADSHEET_TZ) {
    SPREADSHEET_TZ = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || 'Asia/Seoul';
  }
  return SPREADSHEET_TZ;
}

function applyTextFormats(sheet, sheetName) {
  const headers = HEADERS[sheetName];
  if (!headers) return;
  const maxRows = Math.max(sheet.getMaxRows(), 2);
  headers.forEach((h, idx) => {
    if (NUMERIC_OR_BOOL_COLUMNS[h]) return;
    sheet.getRange(2, idx + 1, maxRows - 1, 1).setNumberFormat('@');
  });
}

function extractKstDateKey(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Seoul', 'yyyy-MM-dd');
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, 'Asia/Seoul', 'yyyy-MM-dd');
  }
  return '';
}

function isLogFromKstDate(log, dateKey) {
  if (extractKstDateKey(log.dateKey) === dateKey) return true;
  if (log.answeredAt && extractKstDateKey(log.answeredAt) === dateKey) return true;
  return false;
}

function normalizeCell(header, value) {
  if (NUMERIC_OR_BOOL_COLUMNS[header]) return value;
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date) {
    if (header === 'dateKey') {
      return Utilities.formatDate(value, 'Asia/Seoul', 'yyyy-MM-dd');
    }
    return value.toISOString();
  }
  return String(value);
}

function readObjects(sheetName) {
  if (REQUEST_CACHE[sheetName]) {
    return REQUEST_CACHE[sheetName];
  }
  const sheet = getSheet(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    REQUEST_CACHE[sheetName] = [];
    return REQUEST_CACHE[sheetName];
  }
  const headers = HEADERS[sheetName];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const result = values.map((row) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = normalizeCell(h, row[idx]);
    });
    return obj;
  });
  REQUEST_CACHE[sheetName] = result;
  return result;
}

function appendObject(sheetName, obj) {
  const sheet = getSheet(sheetName);
  const headers = HEADERS[sheetName];
  const nextRow = sheet.getLastRow() + 1;
  const row = headers.map((h) => {
    const val = obj[h] !== undefined ? obj[h] : '';
    if (NUMERIC_OR_BOOL_COLUMNS[h]) return val;
    return val === null || val === undefined ? '' : String(val);
  });
  const range = sheet.getRange(nextRow, 1, 1, headers.length);
  const formats = headers.map((h) => (NUMERIC_OR_BOOL_COLUMNS[h] ? 'General' : '@'));
  range.setNumberFormats([formats]);
  range.setValues([row]);
  delete REQUEST_CACHE[sheetName];
}

function updateObjectById(sheetName, idKey, idVal, patch) {
  const sheet = getSheet(sheetName);
  const headers = HEADERS[sheetName];
  const idIdx = headers.indexOf(idKey);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1 || idIdx < 0) return false;

  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (let r = 0; r < values.length; r += 1) {
    if (String(values[r][idIdx]) === String(idVal)) {
      const updated = headers.map((h, c) => {
        const val = patch[h] !== undefined ? patch[h] : values[r][c];
        if (NUMERIC_OR_BOOL_COLUMNS[h]) return val;
        return normalizeCell(h, val);
      });
      sheet.getRange(r + 2, 1, 1, headers.length).setValues([updated]);
      delete REQUEST_CACHE[sheetName];
      return true;
    }
  }
  return false;
}

function deleteObjectById(sheetName, idKey, idVal) {
  const sheet = getSheet(sheetName);
  const headers = HEADERS[sheetName];
  const idIdx = headers.indexOf(idKey);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1 || idIdx < 0) return false;

  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (let r = values.length - 1; r >= 0; r -= 1) {
    if (String(values[r][idIdx]) === String(idVal)) {
      sheet.deleteRow(r + 2);
      delete REQUEST_CACHE[sheetName];
      return true;
    }
  }
  return false;
}

function deleteRowsWhere(sheetName, predicate) {
  const sheet = getSheet(sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return 0;
  const headers = HEADERS[sheetName];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  let removed = 0;
  for (let r = values.length - 1; r >= 0; r -= 1) {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = normalizeCell(h, values[r][idx]);
    });
    if (predicate(obj)) {
      sheet.deleteRow(r + 2);
      removed += 1;
    }
  }
  if (removed > 0) delete REQUEST_CACHE[sheetName];
  return removed;
}

// ============================================================================
// 기본 시드 데이터 (장애인식개선 퀴즈 15문제 + 이벤트 2개 + 공예품 6개)
// ============================================================================

function getSeedQuizzes() {
  return [
    {
      quizId: 'qiz_01',
      category: '올바른 용어',
      question: '장애가 없는 사람을 지칭할 때 사용하는 가장 바람직한 표현은 무엇일까요?',
      options: ['일반인', '정상인', '비장애인', '건강인'],
      correctIndex: 2,
      explanation: "'정상인'이나 '일반인'이라는 표현은 장애인을 비정상이나 특별한 존재로 구분 짓게 됩니다. 장애 유무에 따른 객관적 표현인 '비장애인'이 올바른 표현입니다.",
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_02',
      category: '안내 보행',
      question: '시각장애인의 이동을 도와 안내 보행을 할 때 가장 알맞은 방법은?',
      options: [
        '흰 지팡이를 잡은 손이나 팔을 앞에서 끌어당긴다',
        '내 팔꿈치 위나 어깨를 잡도록 안내하고 반걸음 앞서 걷는다',
        '뒤에서 양 어깨를 밀어주며 방향을 알려준다',
        '말없이 손을 꼭 잡고 빠르게 이동한다',
      ],
      correctIndex: 1,
      explanation: '시각장애인이 스스로 방향과 높낮이 변화를 느낄 수 있도록 돕는 사람의 팔꿈치 위쪽을 가볍게 잡게 하고 반걸음 앞서 걷는 것이 안전합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_03',
      category: '휠체어 에티켓',
      question: '휠체어를 이용하는 분과 대화를 나눌 때 가장 배려 있는 자세는?',
      options: [
        '손잡이를 잡은 채 서서 내려다보며 말한다',
        '무릎을 굽히거나 의자에 앉아 눈높이를 맞추고 대화한다',
        '장애가 있으니 보호자에게 대신 물어본다',
        '대화가 빨리 끝나도록 목소리를 크게 낸다',
      ],
      correctIndex: 1,
      explanation: '고개를 계속 뒤로 젖히면 목에 무리가 가므로, 가능하면 눈높이를 맞추어 직접 당사자와 눈을 바라보며 대화하는 것이 존중의 기본입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_04',
      category: '보조견',
      question: '공공장소나 식당에서 장애인 보조견(안내견)을 만났을 때 올바른 행동은?',
      options: [
        '귀여워서 머리를 쓰다듬고 간식을 준다',
        '이름을 부르며 사진을 찍는다',
        '보조견이 업무에 집중할 수 있도록 만지거나 부르지 않고 지켜본다',
        '출입이 제한되므로 밖에서 기다리게 한다',
      ],
      correctIndex: 2,
      explanation: '보조견 표지를 붙인 장애인 보조견은 정당한 사유 없이 출입을 거부할 수 없으며, 안내 중 주의가 분산되면 위험하므로 눈으로만 예뻐해 주세요.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_05',
      category: '의사소통',
      question: '청각장애인이 수어 통역사와 함께 있을 때 대화하는 올바른 방법은?',
      options: [
        '통역사를 바라보며 "이분께 전달해 주세요"라고 말한다',
        '청각장애인 당사자를 바라보며 평소 속도로 자연스럽게 말한다',
        '입을 크게 벌려 과장된 표정으로 천천히 말한다',
        '대화 내용을 전부 종이에 적어서 통역사에게 준다',
      ],
      correctIndex: 1,
      explanation: '대화의 주체는 통역사가 아니라 당사자입니다. 청각장애인을 직접 바라보고 말하며, 입 모양이 잘 보이도록 정면을 유지하면 더욱 좋습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_06',
      category: '편의시설',
      question: '보도나 복도에 설치된 점자블록 중 동그란 돌기가 있는 "점형 블록"의 의미는?',
      options: [
        '계속 직진해도 안전하다는 표시',
        '계단, 횡단보도, 문 앞 등 주의가 필요하거나 멈춰야 하는 위치 경고',
        '자전거 전용 도로 안내',
        '미끄럼 방지를 위한 장식 타일',
      ],
      correctIndex: 1,
      explanation: '선형 블록은 진행 방향을 안내하고, 점형 블록은 위험 지점이나 방향 전환, 출입구 앞에서 멈춤·주의를 알리는 중요한 안전 신호입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_07',
      category: '유니버설 디자인',
      question: '장애 유무, 나이, 성별과 관계없이 모든 사람이 편리하게 이용할 수 있도록 설계하는 개념은?',
      options: ['배리어 프리', '유니버설 디자인 (보편적 설계)', '실버 디자인', '특수 설계'],
      correctIndex: 1,
      explanation: '유니버설 디자인은 저상버스, 경사로, 자동문처럼 특정 대상만이 아니라 유모차·어린이·어르신·장애인 모두에게 편리한 환경을 만드는 설계 철학입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_08',
      category: '학교 생활',
      question: '장애를 가진 학생이 스스로 과제를 수행하려 할 때 교사의 가장 좋은 지원 태도는?',
      options: [
        '시간이 오래 걸리므로 교사가 대신 완성해 준다',
        '충분한 시간을 기다려 주고 필요한 부분만 최소한으로 지원한다',
        '어려울 것 같아 활동에서 제외하고 쉬게 한다',
        '다른 친구들 앞에서 빠르게 하도록 재촉한다',
      ],
      correctIndex: 1,
      explanation: '과도한 대신 해 주기는 스스로 해내는 성취감과 자립 기회를 빼앗을 수 있습니다. 학생의 속도를 존중하며 필요한 지원만 제공하는 것이 좋습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_09',
      category: '장애의 이해',
      question: '우리나라 전체 등록장애인 중 선천적 장애보다 질병·사고 등 후천적 요인으로 장애를 갖게 되는 비율은 어느 정도일까요?',
      options: ['약 10%', '약 30%', '약 50%', '약 88% 이상'],
      correctIndex: 3,
      explanation: '통계에 따르면 등록장애인의 약 88% 이상이 출생 후 질병이나 사고 등 후천적 원인으로 발생합니다. 장애는 누구에게나 찾아올 수 있는 삶의 한 모습입니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_10',
      category: '올바른 용어',
      question: '휠체어를 이용하는 분을 표현할 때 가장 자연스럽고 존중하는 문장은?',
      options: [
        '휠체어에 갇혀 있는 사람',
        '휠체어를 이용하는(타는) 사람',
        '휠체어 환자',
        '불편한 다리를 가진 사람',
      ],
      correctIndex: 1,
      explanation: '휠체어는 이동을 자유롭게 해주는 보조기기입니다. "갇혀 있다" 같은 부정적 비유 대신 "휠체어를 이용하는 분"으로 표현하는 것이 좋습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_11',
      category: '에티켓',
      question: '엘리베이터나 출입문에서 휠체어 이용자나 시각장애인을 만났을 때 가장 좋은 배려는?',
      options: [
        '미리 묻지 않고 휠체어를 바로 밀어준다',
        '먼저 "도움이 필요하신가요?"라고 물어보고 요청 시 돕는다',
        '빨리 지나갈 수 있게 모른 척 먼저 탄다',
        '문 앞에서 큰 소리로 비키라고 외친다',
      ],
      correctIndex: 1,
      explanation: '상대의 동의 없이 휠체어나 흰 지팡이를 갑자기 잡으면 놀라거나 균형을 잃어 위험할 수 있습니다. 항상 먼저 의사를 여쭙는 것이 기본 에티켓입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_12',
      category: '발달장애 이해',
      question: '발달장애 학생과 의사소통을 할 때 효과적인 방법으로 가장 알맞은 것은?',
      options: [
        '추상적인 비유와 긴 문장을 한 번에 많이 말한다',
        '짧고 명확한 문장과 그림·사진 등 시각 자료를 함께 활용한다',
        '대답이 늦으면 바로 다른 화제로 넘어간다',
        '어린아이 다루듯 반말로 이야기한다',
      ],
      correctIndex: 1,
      explanation: '나이에 맞는 존중의 말투를 유지하되, 구체적이고 짧은 문장과 시각적 안내를 함께 사용하면 이해도와 안정감이 크게 높아집니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_13',
      category: '법과 권리',
      question: '장애를 이유로 정당한 편의 제공을 거부하거나 차별하는 행위를 금지하는 대한민국 법률은?',
      options: ['도로교통법', '장애인차별금지법', '소비자기본법', '건축시행령'],
      correctIndex: 1,
      explanation: '「장애인차별금지 및 권리구제 등에 관한 법률」은 교육, 고용, 시설 이용 등 모든 영역에서 장애를 이유로 한 차별을 금지하고 있습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_14',
      category: '보조공학',
      question: '시각장애인이 컴퓨터나 스마트폰 화면의 글자를 음성으로 들을 수 있도록 해주는 소프트웨어는?',
      options: ['스크린 리더 (화면 낭독기)', '번역기', '블루투스 스피커', '방화벽'],
      correctIndex: 0,
      explanation: '스크린 리더는 화면 속 텍스트와 버튼 설명을 음성이나 점자로 변환해 줍니다. 그래서 이미지에도 대체 텍스트(Alt)를 넣는 웹 접근성이 중요합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_15',
      category: '통합교육',
      question: '장애 학생과 비장애 학생이 같은 교실에서 어울리며 배우는 통합교육의 가장 큰 가치는?',
      options: [
        '시험 성적을 일률적으로 높이기 위해',
        '서로의 다름을 자연스럽게 이해하고 함께 살아가는 공동체 역량을 기르기 위해',
        '교실 인원을 채우기 위해',
        '특별한 행사 때만 함께하기 위해',
      ],
      correctIndex: 1,
      explanation: '통합교육은 모든 학생이 서로의 다양성을 존중하며 협력과 공감 능력을 배우는 소중한 배움의 장입니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_16',
      category: '기념일',
      question: '국민의 장애인에 대한 이해를 깊게 하고 장애인의 재활 의욕을 높이기 위해 제정된 우리나라 「장애인의 날」은 언제일까요?',
      options: ['3월 20일', '4월 20일', '5월 20일', '10월 15일'],
      correctIndex: 1,
      explanation: '매년 4월 20일은 법정기념일인 「장애인의 날」입니다. 만물이 소생하는 4월에 장애인의 재활 의지를 북돋운다는 의미를 담고 있습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_17',
      category: '기념일',
      question: '1926년 송암 박두성 선생이 시각장애인을 위해 한글 점자 「훈맹정음」을 반포한 날을 기념하는 「한글 점자의 날」은?',
      options: ['10월 9일', '10월 15일', '11월 4일', '12월 3일'],
      correctIndex: 2,
      explanation: '매년 11월 4일은 「한글 점자의 날」입니다. 박두성 선생은 한글 창제 원리를 바탕으로 6점식 한글 점자 훈맹정음을 완성했습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_18',
      category: '기념일',
      question: '시각장애인의 권리를 보장하고 사회적 관심을 높이기 위해 세계시각장애인연합회가 지정한 「흰 지팡이의 날」은?',
      options: ['4월 20일', '8월 15일', '10월 15일', '11월 11일'],
      correctIndex: 2,
      explanation: '매년 10월 15일은 「흰 지팡이의 날」입니다. 흰 지팡이는 동정이나 무능의 상징이 아니라 시각장애인의 자립과 성취를 상징합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_19',
      category: '기념일',
      question: '한국수어가 국어와 동등한 자격을 가진 고유한 언어임을 알리기 위해 제정된 「한국수어의 날」은 언제일까요?',
      options: ['2월 3일', '4월 20일', '6월 3일', '9월 23일'],
      correctIndex: 0,
      explanation: '2016년 2월 3일 「한국수화언어법」 제정을 기념해 매년 2월 3일을 「한국수어의 날」로 지정했습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_20',
      category: '시각장애 이해',
      question: '시각장애인이 사용하는 점자(Braille)는 한 칸이 몇 개의 점으로 구성되어 있을까요?',
      options: ['4개 (2×2)', '6개 (2×3)', '8개 (2×4)', '9개 (3×3)'],
      correctIndex: 1,
      explanation: '표준 점자는 가로 2열, 세로 3행의 총 6개 점의 조합으로 글자·숫자·악보 등을 표현합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_21',
      category: '시각장애 이해',
      question: '시각장애가 있는 분과 식당에서 식사할 때 음식 위치를 설명하는 가장 좋은 방법은?',
      options: [
        '"여기 저기 맛있는 반찬이 있어요"라고 말한다',
        '시계 방향(예: 12시 방향 국, 3시 방향 김치)으로 구체적으로 알려준다',
        '묻지 않고 숟가락에 반찬을 계속 올려준다',
        '음식 설명 없이 조용히 식사한다',
      ],
      correctIndex: 1,
      explanation: '"여기, 저기" 같은 지시어보다 시계 방향을 활용해 위치를 구체적으로 안내하면 스스로 편안하게 식사할 수 있습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_22',
      category: '시각장애 이해',
      question: '시각장애인에 대한 설명으로 가장 옳은 것은?',
      options: [
        '모든 시각장애인은 앞이 전혀 보이지 않는 전맹이다',
        '시력이 일부 남아 있는 저시력 시각장애인이 더 많다',
        '모든 시각장애인은 점자를 읽을 수 있다',
        '시각장애인은 스마트폰을 사용할 수 없다',
      ],
      correctIndex: 1,
      explanation: '시각장애인의 상당수는 잔존 시력이 있는 저시력자이며, 확대경·고대비 화면·스크린 리더 등 다양한 보조공학을 활용해 스마트폰도 능숙하게 사용합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_23',
      category: '시각장애 이해',
      question: '시각장애인과 대화를 시작하거나 자리를 떠날 때 가장 배려 있는 에티켓은?',
      options: [
        '말없이 조용히 자리를 비운다',
        '먼저 다가가 자신의 이름을 밝히고, 자리를 떠날 때도 말로 알린다',
        '어깨를 세게 두드려 존재를 알린다',
        '목소리를 평소보다 아주 크게 낸다',
      ],
      correctIndex: 1,
      explanation: '시각장애인은 상대가 다가오거나 떠나는 것을 눈으로 확인하기 어려우므로, 처음에 이름을 밝히고 떠날 때도 인사해 주는 것이 기본 예의입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_24',
      category: '청각장애 이해',
      question: '청각장애인이 사용하는 「한국수어」에 대한 설명으로 옳은 것은?',
      options: [
        '한국어 문장을 손짓으로 그대로 옮긴 보조 수단이다',
        '전 세계 모든 나라의 수어는 똑같다',
        '고유한 문법과 문화를 가진 독립된 언어이다',
        '목소리를 낼 수 없는 사람만 사용한다',
      ],
      correctIndex: 2,
      explanation: '한국수어는 손의 움직임뿐 아니라 표정·입 모양·시선 등 비수지 신호를 포함한 고유한 문법을 가진 독립된 언어이며, 나라마다 수어가 다릅니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_25',
      category: '청각장애 이해',
      question: '청각장애가 있는 분의 주의를 끌고 대화를 시작할 때 가장 적절한 방법은?',
      options: [
        '뒤에서 큰 소리로 이름을 부른다',
        '시야에 들어온 상태에서 손을 가볍게 흔들거나 어깨를 살짝 두드린다',
        '등 뒤에서 갑자기 팔을 붙잡는다',
        '박수를 크게 여러 번 친다',
      ],
      correctIndex: 1,
      explanation: '시야 안에서 손을 가볍게 흔들거나 어깨를 부드럽게 톡톡 두드려 주의를 끈 뒤, 얼굴이 잘 보이도록 정면에서 대화하는 것이 좋습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_26',
      category: '청각장애 이해',
      question: '교실이나 회의에서 청각장애가 있는 분과 대화할 때 방해가 되는 행동은?',
      options: [
        '입 모양이 보이도록 정면을 바라보고 말한다',
        '중요한 내용은 메모나 문자(필담)로 함께 안내한다',
        '입을 손으로 가리거나 등을 돌린 채 말한다',
        '주변 소음이 적은 곳에서 대화한다',
      ],
      correctIndex: 2,
      explanation: '입 모양과 표정(구화)을 함께 참고하는 청각장애인이 많으므로, 입을 가리거나 고개를 돌린 채 말하면 내용을 이해하기 어렵습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_27',
      category: '청각장애 이해',
      question: '보청기나 인공와우를 착용한 청각장애인에 대한 설명으로 옳은 것은?',
      options: [
        '착용하면 비장애인과 완전히 똑같이 모든 소리가 들린다',
        '소리를 증폭·전달해 도움을 주지만 시끄러운 곳에서는 말소리 구분이 여전히 어려울 수 있다',
        '보청기를 끼면 수어나 자막이 전혀 필요 없다',
        '물속에서도 자유롭게 착용할 수 있다',
      ],
      correctIndex: 1,
      explanation: '보청기·인공와우는 소리를 듣는 데 큰 도움을 주지만 주변 소음까지 함께 들릴 수 있어, 조용한 환경과 자막·시각 자료 지원이 여전히 중요합니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_28',
      category: '올바른 용어',
      question: '일상에서 무심코 쓰기 쉬운 장애 비하 표현을 대체하는 올바른 표현으로 짝지어진 것은?',
      options: [
        '장애우 → 장애인',
        '벙어리장갑 → 엄지장갑(손모아장갑)',
        '결정장애 → 선택의 어려움(우유부단함)',
        '모두 올바른 대체 표현이다',
      ],
      correctIndex: 3,
      explanation: '"장애우"는 당사자가 스스로를 지칭하기 어렵고 시혜적 뉘앙스가 있으며, "결정장애·벙어리장갑" 등은 장애를 부정적 의미로 쓰므로 대안 표현을 쓰는 것이 좋습니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_29',
      category: '올바른 용어',
      question: '장애를 가진 사람을 표현할 때 "장애를 앓고 있다" 대신 어떤 표현을 쓰는 것이 바람직할까요?',
      options: [
        '장애에 걸렸다',
        '장애를 가지고 있다 / 장애가 있다',
        '장애로 고통받고 있다',
        '장애 환자이다',
      ],
      correctIndex: 1,
      explanation: '장애는 전염되거나 치료해야만 하는 "질병"이 아니라 개인이 가진 다양한 특성 중 하나이므로 "장애가 있다"로 객관적으로 표현합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_30',
      category: '올바른 용어',
      question: '청각장애인 중 수어를 제1언어로 사용하며 고유한 문화를 공유하는 사람을 존중하여 부르는 표현은?',
      options: ['농아인', '농인', '귀머거리', '무음인'],
      correctIndex: 1,
      explanation: '"농아인"의 "아(啞)"는 말을 못한다는 부정적 의미를 담고 있어, 현재는 수어와 농문화를 가진 주체로서 「농인」이라는 표현을 권장합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_31',
      category: '발달장애 이해',
      question: '우리나라 「발달장애인 권리보장 및 지원에 관한 법률」에서 발달장애에 해당하는 두 가지 장애 유형은?',
      options: [
        '시각장애와 청각장애',
        '지적장애와 자폐성장애',
        '지체장애와 뇌병변장애',
        '언어장애와 호흡기장애',
      ],
      correctIndex: 1,
      explanation: '법률상 발달장애인은 지적장애인과 자폐성장애인, 그 밖에 통상적인 발달이 나타나지 않거나 크게 지연되어 일상생활에 지원이 필요한 사람을 말합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_32',
      category: '발달장애 이해',
      question: '자폐성장애 학생이 교실의 큰 소음이나 갑작스러운 일정 변화에 불안해할 때 가장 도움이 되는 지원은?',
      options: [
        '예고 없이 일정을 수시로 바꿔 적응력을 키운다',
        '하루 일과표나 변경 사항을 그림·글로 미리 안내하고, 잠시 쉴 수 있는 조용한 공간을 마련한다',
        '큰 소리로 주의를 주며 참으라고 한다',
        '교실 밖으로 바로 내보낸다',
      ],
      correctIndex: 1,
      explanation: '예측 가능한 시각적 일정표와 감각 과부하를 진정할 수 있는 안전한 휴식 공간은 자폐성장애 학생의 심리적 안정에 큰 도움이 됩니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_33',
      category: '발달장애 이해',
      question: '성인 발달장애인을 대할 때 지켜야 할 가장 기본적인 언어 예절은?',
      options: [
        '친근감을 위해 처음 만나도 반말을 쓴다',
        '연령에 맞게 존댓말을 사용하되, 이해하기 쉬운 단어와 문장으로 말한다',
        '본인 대신 항상 보호자에게만 질문한다',
        '어린아이처럼 이름을 귀엽게 변형해 부른다',
      ],
      correctIndex: 1,
      explanation: '발달장애가 있다고 해서 어린아이로 대우해서는 안 됩니다. 나이에 걸맞은 존중과 존댓말을 지키면서 쉽고 명확하게 소통하는 것이 올바릅니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_34',
      category: '보조공학',
      question: '말로 의사소통하기 어려운 장애 학생이 그림판, 글자판, 태블릿 음성 앱 등을 활용해 소통하도록 돕는 도구와 방법을 무엇이라 할까요?',
      options: [
        'AAC (보완대체의사소통)',
        'GPS (위성항법장치)',
        'VPN (가상사설망)',
        'NFC (근거리무선통신)',
      ],
      correctIndex: 0,
      explanation: 'AAC(Augmentative and Alternative Communication)는 구어 표현이 어려운 학생이 그림·상징·음성출력기기 등으로 자신의 생각을 표현하게 돕는 핵심 도구입니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_35',
      category: '보조공학',
      question: '시각장애인을 위해 영상의 장면·인물 표정·자막 내용을 음성으로 설명해 주는 접근성 서비스는?',
      options: ['화면해설 방송', '자동 번역', '음성 변조', '배속 재생'],
      correctIndex: 0,
      explanation: '화면해설은 대사 사이의 빈 시간에 화면의 시각 정보를 음성으로 전달해 시각장애인도 영화·수업 영상을 온전히 감상할 수 있게 돕습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_36',
      category: '보조공학',
      question: '웹사이트나 가정통신문 PDF를 만들 때 시각장애인의 접근성을 높이기 위해 이미지에 반드시 넣어야 하는 것은?',
      options: ['화려한 테두리', '대체 텍스트(이미지 설명 글)', '워터마크', '배경 음악'],
      correctIndex: 1,
      explanation: '스크린 리더는 이미지 자체를 읽지 못하므로, 이미지의 핵심 내용을 담은 대체 텍스트(Alt text)를 제공해야 시각장애인도 동등하게 정보를 얻을 수 있습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_37',
      category: '보조공학',
      question: '최근 카페나 식당에 많아진 무인 주문기(키오스크)가 장애인에게 장벽이 되는 이유로 거리가 먼 것은?',
      options: [
        '화면 높이가 높아 휠체어 이용자가 누르기 어렵다',
        '터치스크린이라 점자나 음성 안내 없이는 시각장애인이 이용하기 어렵다',
        '메뉴가 복잡하고 제한 시간이 짧아 발달장애인·어르신이 당황하기 쉽다',
        '카드 결제가 가능해서 누구나 쉽게 이용할 수 있다',
      ],
      correctIndex: 3,
      explanation: '배리어프리 키오스크는 낮은 화면 모드, 음성 안내, 점자 키패드, 쉬운 화면 구성을 갖추어 모든 사람이 차별 없이 이용할 수 있도록 설계됩니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_38',
      category: '휠체어 에티켓',
      question: '휠체어를 타고 경사로를 내려갈 때 안전을 위해 돕는 올바른 방법은?',
      options: [
        '앞을 보고 빠르게 내려간다',
        '경사가 가파를 경우 휠체어를 뒤로 돌려(뒤방향으로) 천천히 내려간다',
        '손잡이를 놓아 스스로 속도를 조절하게 한다',
        '앞바퀴를 내린 채 뛰어 내려간다',
      ],
      correctIndex: 1,
      explanation: '가파른 내리막길에서는 앞으로 내려가면 탑승자가 앞으로 쏠릴 위험이 있으므로, 탑승자의 동의를 구한 뒤 뒤로 돌아 천천히 내려가는 것이 안전합니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_39',
      category: '휠체어 에티켓',
      question: '휠체어 이용자가 곁에 있을 때 휠체어를 대하는 태도로 가장 옳은 것은?',
      options: [
        '빈 공간처럼 휠체어 손잡이에 기대거나 가방을 건다',
        '휠체어를 탑승자의 신체 일부처럼 존중하고 허락 없이 만지거나 밀지 않는다',
        '대화 중에 휠체어를 다른 곳으로 옮겨 놓는다',
        '바퀴를 발로 밟아 고정해 준다',
      ],
      correctIndex: 1,
      explanation: '휠체어는 이용자의 개인 공간이자 이동 수단입니다. 허락 없이 기대거나 밀거나 물건을 거는 행동은 큰 실례이자 안전사고의 원인이 됩니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_40',
      category: '편의시설',
      question: '장애인전용주차구역 이용에 대한 설명으로 옳은 것은?',
      options: [
        '잠깐 5분 정도 정차하는 것은 괜찮다',
        '주차구역 앞을 가로막아 이중주차하는 것은 위반이 아니다',
        '보행상 장애가 있는 장애인이 탑승하고 주차가능 표지를 부착한 차량만 주차할 수 있다',
        '비어 있으면 임산부나 어르신 차량도 언제든 주차할 수 있다',
      ],
      correctIndex: 2,
      explanation: '장애인전용주차구역은 휠체어 승하차에 필요한 넓은 공간이 필수이므로, 비대상 차량의 주차뿐 아니라 진입로에 물건을 쌓거나 가로막는 주차 방해 행위도 엄격히 금지됩니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_41',
      category: '편의시설',
      question: '횡단보도 신호등 기둥에 설치되어 버튼을 누르면 위치와 보행 신호를 소리로 알려주는 시각장애인용 편의시설은?',
      options: ['음향신호기', '과속단속기', '가로등 스위치', '비상벨'],
      correctIndex: 0,
      explanation: '음향신호기는 버튼이나 전용 리모컨으로 작동하며, 현재 위치와 녹색 보행 신호 여부를 새소리·귀뚜라미소리 및 음성으로 안내해 안전한 횡단을 돕습니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_42',
      category: '편의시설',
      question: '출입구 계단이 없고 차체 바닥이 낮아 휠체어·유모차·어르신이 쉽게 승하차할 수 있는 버스는?',
      options: ['고속버스', '저상버스', '2층버스', '셔틀버스'],
      correctIndex: 1,
      explanation: '저상버스는 탑승구 경사로(슬로프)와 휠체어 고정 공간을 갖추어 이동약자의 대중교통 이용권을 보장하는 대표적인 유니버설 디자인 교통수단입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_43',
      category: '편의시설',
      question: '복도나 보도의 점자블록 위에 물건을 쌓아두거나 자전거를 세워두면 안 되는 가장 큰 이유는?',
      options: [
        '미관상 보기 좋지 않아서',
        '청소하기가 불편해서',
        '시각장애인이 보행 중 장애물에 부딪히거나 길을 잃어 크게 다칠 수 있어서',
        '타일이 깨질 수 있어서',
      ],
      correctIndex: 2,
      explanation: '점자블록은 시각장애인의 눈과 같은 안전한 길잡이입니다. 블록 위에 물건·화분·자전거를 두면 충돌 사고나 차도 이탈 등 심각한 위험으로 이어집니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_44',
      category: '장애의 이해',
      question: '우리나라 「장애인복지법」에서 규정하고 있는 법정 장애 유형은 총 몇 가지일까요?',
      options: ['5가지', '10가지', '15가지', '25가지'],
      correctIndex: 2,
      explanation: '우리나라는 지체·시각·청각·언어·뇌병변 등 신체적 장애 12종과 지적·자폐성·정신장애 등 정신적 장애 3종을 합쳐 총 15개 법정 장애 유형을 두고 있습니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_45',
      category: '장애의 이해',
      question: '겉으로 드러나지 않아 주변에서 오해하기 쉬운 내부기관 장애(심장·신장·호흡기·간·장루요루·뇌전증 등)에 대한 태도로 옳은 것은?',
      options: [
        '겉모습이 멀쩡해 보이므로 배려가 필요 없다고 생각한다',
        '외형만으로 장애 여부를 단정 짓지 않고 당사자의 요청과 필요를 존중한다',
        '장애인 등록증을 보여달라고 먼저 요구한다',
        '무조건 모든 활동에서 제외한다',
      ],
      correctIndex: 1,
      explanation: '장애의 상당수는 겉으로 바로 보이지 않는 내부장애나 정신적 장애입니다. 외모로 판단하지 않고 상대의 어려움을 있는 그대로 존중하는 태도가 중요합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_46',
      category: '장애의 이해',
      question: '뇌병변장애로 인해 발음이 다소 어눌하거나 말이 느린 분과 대화할 때 가장 적절한 태도는?',
      options: [
        '답답해서 말을 중간에 끊고 내가 추측해서 말한다',
        '끝까지 차분히 기다려 경청하고, 못 알아들었을 때는 솔직하게 다시 여쭙는다',
        '못 알아들었지만 민망할까 봐 그냥 고개만 끄덕인다',
        '대화를 피하고 서면으로만 진행한다',
      ],
      correctIndex: 1,
      explanation: '말이 끝날 때까지 충분한 시간을 두고 경청하는 것이 가장 중요합니다. 잘 이해하지 못했을 때는 아는 척 넘기기보다 정중히 다시 여쭙는 것이 진정한 존중입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_47',
      category: '장애의 이해',
      question: '장애를 개인의 결함이 아니라, 계단·편견·정보 부족 같은 "사회적 장벽"이 만드는 문제로 바라보는 관점은?',
      options: ['장애의 의료적 모델', '장애의 사회적 모델', '장애의 시혜적 모델', '장애의 개인적 모델'],
      correctIndex: 1,
      explanation: '사회적 모델은 장애인을 고쳐야 할 대상이 아니라, 경사로·자막·인식 개선처럼 사회의 물리적·제도적 장벽을 없애 모두가 함께 살아가야 한다고 봅니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_48',
      category: '장애의 이해',
      question: '뇌전증(간질) 발작을 일으킨 학생이나 동료를 발견했을 때 가장 올바른 응급 대처는?',
      options: [
        '입에 수건이나 손가락을 억지로 넣어 혀를 깨물지 않게 한다',
        '팔다리를 강하게 붙잡아 움직이지 못하게 한다',
        '주변 위험한 물건을 치우고 고개를 옆으로 돌려 기도를 확보하며 발작 시간을 확인한다',
        '즉시 찬물을 얼굴에 뿌려 깨운다',
      ],
      correctIndex: 2,
      explanation: '입에 물건을 넣거나 몸을 억지로 누르면 오히려 질식·골절 위험이 큽니다. 주변을 안전하게 치우고 고개를 옆으로 돌려 기도를 확보하며, 5분 이상 지속되면 119에 신고합니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_49',
      category: '학교 생활',
      question: '특수교육대상학생 개개인의 능력과 요구에 맞추어 매 학기 수립하는 맞춤형 교육 계획을 무엇이라 할까요?',
      options: [
        'IEP (개별화교육계획)',
        'SWOT 분석',
        '학사일정표',
        '생활기록부',
      ],
      correctIndex: 0,
      explanation: 'IEP(Individualized Education Program)는 담임교사·특수교사·보호자 등이 함께 참여해 학생의 강점과 지원 목표를 세우는 법정 교육 계획입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_50',
      category: '학교 생활',
      question: '현장체험학습이나 체육대회를 계획할 때 장애 학생도 함께 참여할 수 있도록 하는 가장 좋은 방법은?',
      options: [
        '안전을 이유로 장애 학생은 학교에 남아 자습하게 한다',
        '사전 답사 시 이동 동선·화장실·활동 규칙을 점검해 모두가 참여할 수 있는 대안을 함께 설계한다',
        '당일 현장에서 상황에 따라 즉흥적으로 결정한다',
        '보호자가 동행하지 않으면 참여를 제한한다',
      ],
      correctIndex: 1,
      explanation: '기획 단계부터 접근성과 참여 방식을 함께 고려하면 장애 학생도 친구들과 동등하게 추억을 쌓을 수 있으며, 정당한 편의 제공은 교육기관의 책무입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_51',
      category: '학교 생활',
      question: '시험이나 평가 상황에서 장애 학생에게 시험 시간 연장, 확대 시험지, 대독·대필 등을 제공하는 것은?',
      options: [
        '다른 학생에 대한 역차별이다',
        '장애로 인한 불리함을 해소하고 공정하게 실력을 발휘하도록 돕는 "정당한 편의 제공"이다',
        '담임교사의 개인적 호의일 뿐이다',
        '수행평가에서는 적용할 수 없다',
      ],
      correctIndex: 1,
      explanation: '정당한 편의 제공은 특혜가 아니라 출발선을 같게 맞추어 장애 학생이 자신의 학습 역량을 공정하게 평가받도록 보장하는 법적 권리입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_52',
      category: '학교 생활',
      question: '통합학급에서 비장애 학생들에게 장애 친구를 소개할 때 가장 바람직한 방향은?',
      options: [
        '"불쌍하고 약한 친구니까 무조건 양보해 줘야 해"라고 말한다',
        '장애 학생의 흥미·강점과 함께 서로 다를 수 있는 점, 자연스럽게 돕는 방법을 안내한다',
        '장애에 대해 아예 언급하지 않고 비밀로 한다',
        '장애 학생이 교실에 없을 때만 따로 이야기한다',
      ],
      correctIndex: 1,
      explanation: '동정이나 일방적 시혜가 아니라, 각자 잘하는 것과 도움이 필요한 부분이 다른 "동등한 친구"로 이해하도록 돕는 것이 건강한 통합학급 문화를 만듭니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_53',
      category: '학교 생활',
      question: '교육청 단위로 설치되어 특수교육대상자 진단·평가, 순회교육, 보조공학기기 대여 등을 지원하는 전문 기관은?',
      options: ['특수교육지원센터', '청소년수련관', '주민자치센터', '고용복지센터'],
      correctIndex: 0,
      explanation: '각 교육지원청의 특수교육지원센터는 학교와 가정을 위해 진단·평가, 치료지원, 보조공학기기 대여, 통합교육 컨설팅 등 다양한 지원을 제공합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_54',
      category: '통합교육',
      question: '통합학급 담임교사와 특수교사가 함께 수업을 계획하고 역할을 나누어 진행하는 교수 형태를 무엇이라 할까요?',
      options: ['협력교수 (Co-teaching)', '자율학습', '단독강의', '보충수업'],
      correctIndex: 0,
      explanation: '협력교수는 일반교사와 특수교사가 각자의 전문성을 결합해 통합학급 모든 학생의 학습 참여를 높이는 효과적인 통합교육 모델입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_55',
      category: '통합교육',
      question: '모든 학생의 다양한 학습 스타일과 요구를 고려해 수업 자료·표현 방식·참여 방법을 다양하게 설계하는 교육 프레임워크는?',
      options: [
        'UDL (보편적 학습설계)',
        'PBL (프로젝트 학습)',
        'STEAM 교육',
        '플립러닝',
      ],
      correctIndex: 0,
      explanation: '보편적 학습설계(Universal Design for Learning)는 텍스트·영상·그림·체험 등 다양한 경로를 제공해 장애 학생뿐 아니라 모든 학생의 배움을 돕습니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_56',
      category: '법과 권리',
      question: '우리나라 학교·공공기관·기업 등에서 연 1회 이상 의무적으로 실시해야 하는 법정 교육은?',
      options: ['직장 내 장애인 인식개선 교육', '외국어 회화 교육', '주식 투자 교육', '요리 실습 교육'],
      correctIndex: 0,
      explanation: '장애인복지법 및 장애인고용촉진법에 따라 학교와 사업장은 연 1회 이상 장애인 인식개선 교육을 실시하여 편견 없는 환경을 만들어야 합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_57',
      category: '법과 권리',
      question: '유엔(UN)이 채택하고 우리나라도 비준한, 장애인의 존엄성과 완전한 사회 참여를 보장하는 국제 인권 조약은?',
      options: [
        '유엔 장애인권리협약 (UN CRPD)',
        '파리기후협약',
        '제네바협약',
        '아동권리선언',
      ],
      correctIndex: 0,
      explanation: '유엔 장애인권리협약은 장애인을 보호의 대상이 아닌 "권리의 주체"로 명시하며, "우리 없이 우리에 대해 결정하지 말라"는 당사자 참여 원칙을 강조합니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_58',
      category: '법과 권리',
      question: '일정 규모 이상의 공공기관과 민간기업이 전체 근로자 중 일정 비율 이상을 장애인으로 고용하도록 정한 제도는?',
      options: ['장애인 의무고용제도', '최저임금제도', '유연근무제도', '정년연장제도'],
      correctIndex: 0,
      explanation: '장애인 의무고용제도는 장애인이 직업을 통해 자립하고 사회에 참여할 수 있도록 일할 권리를 제도적으로 보장합니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_59',
      category: '유니버설 디자인',
      question: '다음 중 원래 장애인의 편의를 위해 개발되었지만 오늘날 비장애인 모두가 널리 사용하는 발명품이 아닌 것은?',
      options: [
        '전동 칫솔',
        '오디오북 (음성 도서)',
        '문자 메시지 / 영상 자막',
        '내연기관 자동차',
      ],
      correctIndex: 3,
      explanation: '전동 칫솔, 오디오북, 자막, 음성인식 등은 장애인의 접근성을 높이기 위해 시작되었으나 결국 모두의 삶을 편리하게 만든 "커브컷(Curb-cut) 효과"의 대표 사례입니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_60',
      category: '유니버설 디자인',
      question: '보도와 차도 사이의 턱을 낮춘 경사로가 휠체어 이용자뿐 아니라 유모차·캐리어·배달 카트 이용자 모두에게 도움이 되는 현상을 무엇이라 할까요?',
      options: ['커브컷 효과 (Curb-cut effect)', '나비 효과', '도미노 효과', '플라시보 효과'],
      correctIndex: 0,
      explanation: '커브컷 효과는 사회적 약자를 위한 배려와 설계가 결국 사회 전체 구성원 모두의 편익으로 돌아온다는 사실을 보여줍니다.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_61',
      category: '보조견',
      question: '장애인 보조견의 종류에는 시각장애인 안내견만 있을까요?',
      options: [
        '네, 시각장애인 안내견만 법정 보조견이다',
        '아니요, 청각장애인 도우미견·지체장애인 도우미견·치료도우미견 등 다양한 보조견이 있다',
        '반려견이라면 모두 보조견으로 인정된다',
        '실내에서는 어떤 보조견도 활동할 수 없다',
      ],
      correctIndex: 1,
      explanation: '장애인 보조견에는 시각장애인 안내견 외에도 소리를 알려주는 청각 도우미견, 물건을 집어주는 지체 도우미견 등이 있으며 모두 법적으로 출입이 보장됩니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_62',
      category: '에티켓',
      question: '장애인에 대한 칭찬이나 격려 중 오히려 편견이 담겨 있어 주의해야 할 표현은?',
      options: [
        '"발표 자료가 정말 체계적이고 이해하기 쉬웠어요!"',
        '"장애가 있는데도 이렇게 잘하시다니 정말 대단하고 감동적이에요!"',
        '"함께 협업해 주셔서 프로젝트가 잘 마무리되었습니다."',
        '"오늘 아이디어가 참 좋았습니다."',
      ],
      correctIndex: 1,
      explanation: '일상적인 성취에 "장애가 있는데도"라는 단서를 붙이는 것은 장애인을 낮게 전제하는 "영감 포르노(과도한 영웅화)"가 될 수 있습니다. 성과 그 자체를 자연스럽게 인정해 주세요.',
      rewardCoins: 15,
    },
    {
      quizId: 'qiz_63',
      category: '에티켓',
      question: '장애가 있는 동료 교사나 학부모와 회의를 진행할 때 가장 바람직한 사전 준비는?',
      options: [
        '별도 확인 없이 평소 방식대로만 진행한다',
        '회의 전 필요한 편의 지원(자료 사전 공유, 좌석 배치, 자막·통역 등)이 있는지 자연스럽게 여쭙는다',
        '배려 차원에서 회의 참석을 면제한다',
        '회의가 끝난 뒤 요약본만 따로 전달한다',
      ],
      correctIndex: 1,
      explanation: '상대에게 필요한 지원을 미리 여쭙고 준비하는 것은 배제가 아닌 동등한 참여를 보장하는 가장 세련된 프로페셔널 에티켓입니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_64',
      category: '의사소통',
      question: '영상 자료를 수업이나 연수에 활용할 때 청각장애인뿐 아니라 모든 시청자의 이해를 높이는 간단한 실천은?',
      options: [
        '배경 음악을 크게 튼다',
        '정확한 한글 자막(폐쇄자막)을 켜서 상영한다',
        '재생 속도를 1.5배로 높인다',
        '화면 밝기를 어둡게 한다',
      ],
      correctIndex: 1,
      explanation: '자막을 켜는 작은 습관 하나만으로 청각장애인은 물론 주변이 소란스러운 환경이나 낯선 용어가 나올 때 모든 사람의 이해도가 높아집니다.',
      rewardCoins: 10,
    },
    {
      quizId: 'qiz_65',
      category: '장애의 이해',
      question: '장애인식개선의 궁극적인 목표로 가장 알맞은 것은?',
      options: [
        '장애인을 특별히 보호해야 할 약자로만 바라보는 것',
        '장애를 극복해야 할 시련으로 강조하는 것',
        '장애를 인간의 다양한 모습 중 하나로 존중하고 누구나 동등하게 살아가는 사회를 만드는 것',
        '장애인과 비장애인의 생활 공간을 완전히 분리하는 것',
      ],
      correctIndex: 2,
      explanation: '장애인식개선은 동정이나 특별 대우가 아니라, 서로의 다름을 자연스럽게 인정하고 모두가 존엄한 시민으로 함께 살아가는 문화를 만드는 일입니다.',
      rewardCoins: 15,
    },
  ];
}

function getSeedEvents() {
  return [
    {
      eventId: 'evt_welcome_quiz',
      title: '사.사 (사람을 사랑하자) 오픈 기념! 보너스 퀴즈',
      description: '우리반 공예품 마켓 오픈을 기념하여 드리는 특별 보너스 문제예요. 맞히면 30코인을 바로 드립니다!',
      type: 'QUIZ',
      question: '장애인의 날은 매년 며칠일까요?',
      options: ['3월 20일', '4월 20일', '5월 20일', '10월 20일'],
      correctIndex: 1,
      secretCode: '',
      rewardCoins: 30,
      maxParticipants: 0,
    },
    {
      eventId: 'evt_secret_code',
      title: '교실 깜짝 방문 비밀코드 이벤트',
      description: '우리반 공예품 전시 코너 또는 안내 포스터에 적힌 오늘의 비밀코드를 입력하면 25코인을 드려요! (체험 코드: 함께해요)',
      type: 'CODE',
      question: '',
      options: [],
      correctIndex: 0,
      secretCode: '함께해요',
      rewardCoins: 25,
      maxParticipants: 50,
    },
  ];
}

function getSeedProducts() {
  return [
    {
      productId: 'prd_keyring',
      name: '파스텔 비즈 데이지 키링',
      creatorName: '하늘반 지우',
      description: '알록달록 파스텔 비즈를 하나하나 꿰어 만든 귀여운 데이지 꽃 키링입니다. 가방이나 교실 열쇠에 달기 좋아요.',
      priceCoins: 30,
      stock: 8,
      imageUrl: '',
      category: '악세서리',
    },
    {
      productId: 'prd_bookmark',
      name: '네잎클로버 압화 책갈피',
      creatorName: '하늘반 민준',
      description: '학생들이 직접 말린 꽃잎과 클로버를 라미네이팅해 정성스럽게 만든 책갈피입니다. 독서할 때 마음이 따뜻해져요.',
      priceCoins: 20,
      stock: 12,
      imageUrl: '',
      category: '문구',
    },
    {
      productId: 'prd_pot',
      name: '미소 다육이 미니 도자기 화분',
      creatorName: '하늘반 서연',
      description: '점토를 빚어 웃는 얼굴을 그려 구운 미니 화분에 튼튼한 다육이를 심었습니다. 교무실 책상 위 힐링 아이템!',
      priceCoins: 50,
      stock: 5,
      imageUrl: '',
      category: '인테리어',
    },
    {
      productId: 'prd_coaster',
      name: '포근 마크라메 컵받침',
      creatorName: '하늘반 도윤',
      description: '면 로프를 매듭지어 짠 내추럴 감성의 티 코스터입니다. 따뜻한 커피나 차 한 잔과 잘 어울려요.',
      priceCoins: 35,
      stock: 6,
      imageUrl: '',
      category: '생활소품',
    },
    {
      productId: 'prd_soap',
      name: '라벤더 꿀 천연 수제비누',
      creatorName: '하늘반 수아',
      description: '은은한 라벤더 향과 보습 성분을 담아 정성껏 굳힌 핸드메이드 비누입니다. 선물용 파우치에 담아 드려요.',
      priceCoins: 40,
      stock: 7,
      imageUrl: '',
      category: '생활소품',
    },
    {
      productId: 'prd_postcard',
      name: '응원 한마디 캘리그라피 엽서 3종',
      creatorName: '하늘반 예준',
      description: '선생님께 전하는 따뜻한 응원의 문구를 붓펜으로 직접 써서 만든 수채화 엽서 세트입니다.',
      priceCoins: 25,
      stock: 10,
      imageUrl: '',
      category: '문구',
    },
  ];
}
