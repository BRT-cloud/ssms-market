import type {
  AdminDashboardData,
  AdminEvent,
  AdminEventSubmission,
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
  QuizSubmitResult,
  User,
} from '../types';
import { getConnectionConfig, setStoredToken } from './config';
import { callGasAction } from './gasApi';
import { callMockAction } from './localMockApi';

async function request<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const config = getConnectionConfig();
  if (config.mode === 'gas' && config.gasUrl) {
    return callGasAction<T>(action, payload);
  }
  return callMockAction<T>(action, payload);
}

export const api = {
  async registerOrLogin(params: {
    mode: 'login' | 'register';
    name: string;
    department?: string;
    pin: string;
  }): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('auth.registerOrLogin', params);
    setStoredToken(res.token);
    return res;
  },

  async adminLogin(pin: string): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('auth.adminLogin', { pin });
    setStoredToken(res.token);
    return res;
  },

  async getMe(): Promise<{ user: User }> {
    return request<{ user: User }>('auth.me');
  },

  async changePin(currentPin: string, newPin: string): Promise<{ updated: boolean }> {
    return request('auth.changePin', { currentPin, newPin });
  },

  async logout(): Promise<void> {
    try {
      await request('auth.logout');
    } finally {
      setStoredToken('');
    }
  },

  async getDailyQuiz(): Promise<DailyQuizState> {
    return request<DailyQuizState>('quiz.getDaily');
  },

  async submitQuiz(quizId: string, selectedIndex: number): Promise<QuizSubmitResult> {
    return request<QuizSubmitResult>('quiz.submit', { quizId, selectedIndex });
  },

  async listEvents(): Promise<PublicEvent[]> {
    return request<PublicEvent[]>('event.list');
  },

  async participateEvent(
    eventId: string,
    answer: { selectedIndex?: number; secretCode?: string; answerText?: string }
  ): Promise<EventParticipateResult> {
    return request<EventParticipateResult>('event.participate', { eventId, ...answer });
  },

  async listProducts(): Promise<Product[]> {
    return request<Product[]>('product.list');
  },

  async createPayToken(): Promise<PayTokenInfo> {
    return request<PayTokenInfo>('pay.createToken');
  },

  async lookupPayToken(payToken: string): Promise<PosTokenLookup> {
    return request<PosTokenLookup>('pay.lookupToken', { payToken });
  },

  async payByProductQr(productId: string, quantity: number): Promise<PaymentReceipt> {
    return request<PaymentReceipt>('pay.byProductQr', { productId, quantity });
  },

  async payByPosQr(
    payToken: string,
    items: Array<{ productId: string; quantity: number }>
  ): Promise<PaymentReceipt> {
    return request<PaymentReceipt>('pay.byPosQr', { payToken, items });
  },

  async getUserHistory(): Promise<{ orders: Order[]; ledger: CoinLedgerEntry[] }> {
    return request('user.history');
  },

  async getAdminDashboard(): Promise<AdminDashboardData> {
    return request<AdminDashboardData>('admin.dashboard');
  },

  async listAdminUsers(): Promise<AdminUserRow[]> {
    return request<AdminUserRow[]>('admin.users');
  },

  async adjustUserCoins(userId: string, delta: number, memo: string): Promise<{ newBalance: number }> {
    return request('admin.adjustCoins', { userId, delta, memo });
  },

  async saveProduct(product: Partial<Product>): Promise<Product> {
    return request<Product>('admin.products.save', product as Record<string, unknown>);
  },

  async deleteProduct(productId: string): Promise<{ deleted: boolean }> {
    return request('admin.products.delete', { productId });
  },

  async listAdminQuizzes(): Promise<AdminQuiz[]> {
    return request<AdminQuiz[]>('admin.quizzes.list');
  },

  async saveQuiz(quiz: Partial<AdminQuiz>): Promise<AdminQuiz> {
    return request<AdminQuiz>('admin.quizzes.save', quiz as Record<string, unknown>);
  },

  async deleteQuiz(quizId: string): Promise<{ deleted: boolean }> {
    return request('admin.quizzes.delete', { quizId });
  },

  async listAdminEvents(): Promise<AdminEvent[]> {
    return request<AdminEvent[]>('admin.events.list');
  },

  async saveEvent(event: Partial<AdminEvent>): Promise<AdminEvent> {
    return request<AdminEvent>('admin.events.save', event as Record<string, unknown>);
  },

  async deleteEvent(eventId: string): Promise<{ deleted: boolean }> {
    return request('admin.events.delete', { eventId });
  },

  async listEventSubmissions(eventId: string): Promise<AdminEventSubmission[]> {
    return request<AdminEventSubmission[]>('admin.events.submissions', { eventId });
  },

  async approveEventSubmission(
    logId: string
  ): Promise<{ approved: boolean; earnedCoins: number; newBalance: number }> {
    return request('admin.events.approve', { logId });
  },

  async listAdminOrders(): Promise<Order[]> {
    return request<Order[]>('admin.orders');
  },

  async changeAdminPin(currentPin: string, newPin: string): Promise<{ updated: boolean }> {
    return request('admin.changeAdminPin', { currentPin, newPin });
  },
};
