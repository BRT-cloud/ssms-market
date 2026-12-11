export type UserRole = 'teacher' | 'admin';

export interface User {
  userId: string;
  name: string;
  department: string;
  coins: number;
  role: UserRole;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AdminUserRow extends User {
  orderCount: number;
  quizCount: number;
}

export interface PublicQuiz {
  quizId: string;
  category: string;
  question: string;
  options: string[];
  rewardCoins: number;
}

export interface AdminQuiz extends PublicQuiz {
  correctIndex: number;
  explanation: string;
  isActive: boolean;
  createdAt: string;
}

export interface QuizHistoryItem {
  logId: string;
  quizId: string;
  question: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  explanation: string;
  isCorrect: boolean;
  earnedCoins: number;
  answeredAt: string;
}

export interface DailyQuizState {
  dateKey: string;
  dailyLimit: number;
  answeredCount: number;
  remainingCount: number;
  todayEarnedCoins: number;
  currentQuiz: PublicQuiz | null;
  todayHistory: QuizHistoryItem[];
}

export interface QuizSubmitResult {
  isCorrect: boolean;
  correctIndex: number;
  explanation: string;
  earnedCoins: number;
  newBalance: number;
  daily: DailyQuizState;
}

export type EventType = 'QUIZ' | 'CODE' | 'TEXT';

export interface PublicEvent {
  eventId: string;
  title: string;
  description: string;
  type: EventType;
  question: string;
  options: string[];
  rewardCoins: number;
  maxParticipants: number;
  participantCount: number;
  isFull: boolean;
  participated: boolean;
  earnedCoins: number;
  isCorrect: boolean;
  autoReward?: boolean;
  answerText?: string;
  pendingApproval?: boolean;
}

export interface AdminEvent {
  eventId: string;
  title: string;
  description: string;
  type: EventType;
  question: string;
  options: string[];
  correctIndex: number;
  secretCode: string;
  rewardCoins: number;
  maxParticipants: number;
  participantCount: number;
  pendingCount?: number;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
}

export interface AdminEventSubmission {
  logId: string;
  eventId: string;
  userId: string;
  userName: string;
  department: string;
  answerText: string;
  isCorrect: boolean;
  earnedCoins: number;
  participatedAt: string;
}

export interface EventParticipateResult {
  isCorrect: boolean;
  earnedCoins: number;
  newBalance: number;
  message: string;
  pendingApproval?: boolean;
}

export interface Product {
  productId: string;
  name: string;
  creatorName: string;
  description: string;
  priceCoins: number;
  stock: number;
  imageUrl: string;
  category: string;
  isActive: boolean;
  createdAt: string;
}

export type PaymentMethod = 'PRODUCT_QR' | 'POS_QR';

export interface Order {
  orderId: string;
  userId: string;
  userName: string;
  productId: string;
  productName: string;
  quantity: number;
  totalCoins: number;
  paymentMethod: PaymentMethod;
  processedBy: string;
  createdAt: string;
}

export interface CoinLedgerEntry {
  ledgerId: string;
  userId: string;
  delta: number;
  balanceAfter: number;
  reasonType: 'QUIZ_REWARD' | 'EVENT_REWARD' | 'PURCHASE' | 'ADMIN_ADJUST';
  refId: string;
  memo: string;
  createdAt: string;
}

export interface PayTokenInfo {
  payToken: string;
  expiresAt: string;
  userCoins: number;
}

export interface PosTokenLookup {
  payToken: string;
  expiresAt: string;
  teacher: User;
}

export interface PaymentReceipt {
  orders: Order[];
  totalCoins: number;
  newBalance: number;
  buyerName: string;
}

export interface AdminDashboardData {
  teacherCount: number;
  todayQuizParticipants: number;
  todayQuizAnswers: number;
  todayCorrectRate: number;
  totalCirculatingCoins: number;
  totalOrders: number;
  totalSpentCoins: number;
  activeProductCount: number;
  recentOrders: Order[];
}

export interface ConnectionConfig {
  mode: 'demo' | 'gas';
  gasUrl: string;
  appSecret: string;
}
