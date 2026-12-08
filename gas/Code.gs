/**
 * 마음공방 (우리반 공예품 QR 코인 마켓 × 장애인식개선 퀴즈)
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
  EventLogs: ['logId', 'eventId', 'userId', 'isCorrect', 'earnedCoins', 'participatedAt'],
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

const APP_VERSION = '1.1.0';
const DAILY_QUIZ_LIMIT = 3;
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
    .createMenu('마음공방 관리')
    .addItem('시트 및 기본 데이터 초기화 (최초 1회)', 'setupSheets')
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

  return '마음공방 시트 및 기본 데이터 초기화가 완료되었습니다!';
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
  const todayLogs = userLogs.filter((l) => String(l.dateKey) === dateKey);

  const picked = pickCurrentQuiz(userId, dateKey, allQuizzes, userLogs, todayLogs);
  const currentQuiz = picked ? toPublicQuiz(picked) : null;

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
  const todayLogs = userLogs.filter((l) => String(l.dateKey) === dateKey);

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
  const rewardCoins = Number(quiz.rewardCoins || 10);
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
    newBalance = adjustUserCoins(userId, earnedCoins, 'QUIZ_REWARD', logId, '오늘의 퀴즈 정답 적립');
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
        earnedCoins: myLog ? Number(myLog.earnedCoins || 0) : 0,
        isCorrect: myLog ? toBool(myLog.isCorrect) : false,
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
  if (ev.type === 'CODE') {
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
  }

  const earnedCoins = isCorrect ? Number(ev.rewardCoins || 0) : 0;
  const logId = makeId('elg');
  appendObject(SHEET_NAMES.EVENT_LOGS, {
    logId,
    eventId,
    userId,
    isCorrect,
    earnedCoins,
    participatedAt: nowIso(),
  });

  const user = findUserById(userId);
  let newBalance = Number(user ? user.coins : 0);
  if (earnedCoins > 0) {
    newBalance = adjustUserCoins(userId, earnedCoins, 'EVENT_REWARD', logId, '깜짝 이벤트: ' + ev.title);
  }

  return {
    isCorrect,
    earnedCoins,
    newBalance,
    message: isCorrect ? '축하합니다! 이벤트 보너스 코인이 지급되었습니다.' : '아쉽지만 오답입니다. 다음 이벤트를 노려보세요!',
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

function handlePayCreateToken(userId) {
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

  const todayLogs = quizLogs.filter((l) => String(l.dateKey) === dateKey);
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
  return readObjects(SHEET_NAMES.EVENTS).map((e) => ({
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
    participantCount: logs.filter((l) => l.eventId === e.eventId).length,
    isActive: toBool(e.isActive),
    startsAt: e.startsAt || '',
    endsAt: e.endsAt || '',
    createdAt: e.createdAt,
  }));
}

function handleAdminEventSave(payload) {
  const isNew = !payload.eventId;
  const eventId = isNew ? makeId('evt') : String(payload.eventId);
  const type = payload.type === 'CODE' ? 'CODE' : 'QUIZ';
  const options = Array.isArray(payload.options) ? payload.options.map((s) => String(s).trim()).filter(Boolean) : [];

  if (!payload.title) throw new Error('이벤트 제목을 입력해 주세요.');
  if (type === 'CODE' && !payload.secretCode) throw new Error('비밀코드를 입력해 주세요.');
  if (type === 'QUIZ' && (!payload.question || options.length < 2)) {
    throw new Error('퀴즈형 이벤트는 질문과 보기 2개 이상이 필요합니다.');
  }

  const record = {
    eventId,
    title: String(payload.title || '').trim(),
    description: String(payload.description || '').trim(),
    type,
    question: String(payload.question || '').trim(),
    optionsJson: JSON.stringify(options),
    correctIndex:
      type === 'QUIZ' ? Math.min(options.length - 1, Math.max(0, Number(payload.correctIndex || 0))) : 0,
    secretCode: String(payload.secretCode || '').trim(),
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

function toPublicQuiz(q) {
  return {
    quizId: q.quizId,
    category: q.category,
    question: q.question,
    options: parseJsonArray(q.optionsJson),
    rewardCoins: Number(q.rewardCoins || 10),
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

function normalizeCell(header, value) {
  if (NUMERIC_OR_BOOL_COLUMNS[header]) return value;
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date) {
    if (header === 'dateKey') {
      return Utilities.formatDate(value, getSpreadsheetTz(), 'yyyy-MM-dd');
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
  ];
}

function getSeedEvents() {
  return [
    {
      eventId: 'evt_welcome_quiz',
      title: '마음공방 오픈 기념! 보너스 퀴즈',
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
