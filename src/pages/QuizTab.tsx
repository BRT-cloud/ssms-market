import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Coins,
  Gift,
  KeyRound,
  Loader2,
  MessageSquareText,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../api';
import type { DailyQuizState, PublicEvent, QuizSubmitResult } from '../types';
import { formatCoins } from '../utils/format';
import { isDoubleCoinActive } from '../utils/marketSchedule';
import { applyLocalDailyQuizGuard, recordLocalQuizSolved } from '../utils/quizGuard';

interface QuizTabProps {
  userId: string;
  initialSubTab?: 'quiz' | 'event';
  dailyQuiz: DailyQuizState | null;
  events: PublicEvent[];
  onDailyUpdated: (nextDaily: DailyQuizState, newCoins?: number) => void;
  onEventsUpdated: () => Promise<void>;
  onCoinsChanged: (newBalance: number) => void;
}

export function QuizTab({
  userId,
  initialSubTab = 'quiz',
  dailyQuiz,
  events,
  onDailyUpdated,
  onEventsUpdated,
  onCoinsChanged,
}: QuizTabProps) {
  const [subTab, setSubTab] = useState<'quiz' | 'event'>(initialSubTab);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<QuizSubmitResult | null>(null);
  const [error, setError] = useState('');

  // 이벤트 상태
  const [eventSelections, setEventSelections] = useState<Record<string, number>>({});
  const [eventCodes, setEventCodes] = useState<Record<string, string>>({});
  const [eventMessage, setEventMessage] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [eventLoadingId, setEventLoadingId] = useState<string | null>(null);

  const handleSubmitQuiz = async () => {
    if (!dailyQuiz?.currentQuiz || selectedIdx === null) return;
    if (answered >= limit) {
      setError('오늘의 3문제를 이미 모두 풀었습니다. 내일 다시 도전해 주세요!');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const submittedQuizId = dailyQuiz.currentQuiz.quizId;
      const res = await api.submitQuiz(submittedQuizId, selectedIdx);
      recordLocalQuizSolved(userId, res.daily.dateKey || dailyQuiz.dateKey, submittedQuizId);
      const guardedDaily = applyLocalDailyQuizGuard(userId, res.daily);
      setFeedback({ ...res, daily: guardedDaily });
      onDailyUpdated(guardedDaily, res.newBalance);
    } catch (err) {
      setError(err instanceof Error ? err.message : '답안 제출에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextQuiz = () => {
    if (feedback) {
      onDailyUpdated(feedback.daily, feedback.newBalance);
    }
    setFeedback(null);
    setSelectedIdx(null);
    setError('');
  };

  const handleParticipateEvent = async (ev: PublicEvent) => {
    setEventLoadingId(ev.eventId);
    setEventMessage((prev) => ({ ...prev, [ev.eventId]: { ok: true, text: '' } }));
    try {
      const payload =
        ev.type === 'CODE'
          ? { secretCode: eventCodes[ev.eventId] || '' }
          : ev.type === 'TEXT'
            ? { answerText: eventCodes[ev.eventId] || '' }
            : { selectedIndex: eventSelections[ev.eventId] };
      const res = await api.participateEvent(ev.eventId, payload);
      onCoinsChanged(res.newBalance);
      setEventMessage((prev) => ({
        ...prev,
        [ev.eventId]: {
          ok: res.isCorrect || Boolean(res.pendingApproval),
          text: res.earnedCoins > 0 ? `${res.message} (+${formatCoins(res.earnedCoins)})` : res.message,
        },
      }));
      await onEventsUpdated();
    } catch (err) {
      setEventMessage((prev) => ({
        ...prev,
        [ev.eventId]: {
          ok: false,
          text: err instanceof Error ? err.message : '이벤트 참여에 실패했습니다.',
        },
      }));
    } finally {
      setEventLoadingId(null);
    }
  };

  const answered = dailyQuiz?.answeredCount ?? 0;
  const limit = dailyQuiz?.dailyLimit ?? 3;
  const currentQuiz = answered < limit ? dailyQuiz?.currentQuiz : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-2xl border border-[#EDE6DB] bg-white p-1">
        <button
          type="button"
          onClick={() => setSubTab('quiz')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            subTab === 'quiz' ? 'bg-[#D96B4F] text-white' : 'text-[#786B62]'
          }`}
        >
          <BookOpenCheck className="h-4 w-4" />
          오늘의 퀴즈 ({answered}/{limit})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('event')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            subTab === 'event' ? 'bg-[#E8A838] text-[#2C2420]' : 'text-[#786B62]'
          }`}
        >
          <Gift className="h-4 w-4" />
          깜짝 이벤트 ({events.filter((e) => !e.participated && !e.isFull).length})
        </button>
      </div>

      {subTab === 'quiz' ? (
        <div className="space-y-4">
          {feedback ? (
            <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-sm">
              <div
                className={`flex items-center gap-3 rounded-2xl p-4 ${
                  feedback.isCorrect ? 'bg-[#E6F4EF] text-[#1F5647]' : 'bg-[#FDECE8] text-[#A93D23]'
                }`}
              >
                {feedback.isCorrect ? (
                  <CheckCircle2 className="h-8 w-8 shrink-0 text-[#2F6F5E]" />
                ) : (
                  <XCircle className="h-8 w-8 shrink-0 text-[#D96B4F]" />
                )}
                <div>
                  <h3 className="text-base font-extrabold">
                    {feedback.isCorrect ? '정답입니다! 참 잘하셨어요' : '아쉽지만 오답이에요'}
                  </h3>
                  <p className="mt-0.5 text-xs font-semibold">
                    {feedback.isCorrect
                      ? `+${formatCoins(feedback.earnedCoins)}가 적립되었습니다!`
                      : '아래 해설을 읽고 다음 문제에 도전해 보세요!'}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-2xl bg-[#FAF7F2] p-4">
                <p className="text-xs font-bold text-[#2F6F5E]">장애인식개선 해설</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#2C2420]">
                  {feedback.explanation}
                </p>
              </div>

              <button
                type="button"
                onClick={handleNextQuiz}
                className="mt-4 w-full rounded-2xl bg-[#D96B4F] py-3.5 text-sm font-bold text-white hover:bg-[#C0563B]"
              >
                {feedback.daily.remainingCount > 0
                  ? `다음 문제 풀기 (${feedback.daily.answeredCount}/${feedback.daily.dailyLimit})`
                  : '오늘의 퀴즈 결과 보기'}
              </button>
            </div>
          ) : currentQuiz ? (
            <div className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#FAF7F2] px-3 py-1 text-[11px] font-bold text-[#D96B4F]">
                  {currentQuiz.category}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF6E0] px-3 py-1 text-[11px] font-extrabold text-[#9A6300]">
                  <Coins className="h-3.5 w-3.5 text-[#E8A838]" />
                  {isDoubleCoinActive() ? '🔥 이벤트 적용 · ' : ''}정답 시 +{formatCoins(currentQuiz.rewardCoins)}
                </span>
              </div>

              <p className="mt-3 text-xs font-bold text-[#786B62]">
                오늘 {answered + 1}번째 문제 / 총 {limit}문제
              </p>
              <h3 className="mt-1.5 text-base leading-snug font-extrabold text-[#2C2420]">
                {currentQuiz.question}
              </h3>

              <div role="radiogroup" aria-label="퀴즈 보기 선택" className="mt-4 space-y-2.5">
                {currentQuiz.options.map((opt, idx) => {
                  const chosen = selectedIdx === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="radio"
                      aria-checked={chosen}
                      onClick={() => setSelectedIdx(idx)}
                      className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left text-sm transition ${
                        chosen
                          ? 'border-[#D96B4F] bg-[#FFF4F1] font-bold text-[#2C2420]'
                          : 'border-[#EDE6DB] bg-[#FAF7F2]/50 text-[#2C2420] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          chosen ? 'bg-[#D96B4F] text-white' : 'bg-[#EDE6DB] text-[#786B62]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="mt-3 rounded-xl bg-[#FDECE8] px-3 py-2 text-xs text-[#A93D23]">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={selectedIdx === null || submitting}
                onClick={() => void handleSubmitQuiz()}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D96B4F] py-3.5 text-sm font-bold text-white shadow-xs hover:bg-[#C0563B] disabled:opacity-40"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                정답 제출하기
              </button>
            </div>
          ) : (
            <div className="rounded-3xl border border-[#EDE6DB] bg-white p-6 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6F4EF] text-[#2F6F5E]">
                <Award className="h-8 w-8" />
              </div>
              <h3 className="mt-3 text-lg font-extrabold text-[#2C2420]">
                오늘의 3문제를 모두 풀었어요!
              </h3>
              <p className="mt-1 text-xs text-[#786B62]">
                오늘 획득한 퀴즈 코인:{' '}
                <b className="text-[#D96B4F]">+{formatCoins(dailyQuiz?.todayEarnedCoins ?? 0)}</b>
              </p>
              <p className="mt-2 text-xs text-[#786B62]">
                내일 새로운 3문제가 다시 열립니다. 깜짝 이벤트 탭도 확인해 보세요!
              </p>
            </div>
          )}

          {dailyQuiz && dailyQuiz.todayHistory.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-[#786B62]">오늘 내가 푼 문제 복습</h4>
              {dailyQuiz.todayHistory.map((item, idx) => (
                <div
                  key={item.logId}
                  className="rounded-2xl border border-[#EDE6DB] bg-white p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        item.isCorrect ? 'text-[#2F6F5E]' : 'text-[#D96B4F]'
                      }`}
                    >
                      {item.isCorrect ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {idx + 1}번 문제 · {item.isCorrect ? `정답 (+${item.earnedCoins}C)` : '오답'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-bold text-[#2C2420]">{item.question}</p>
                  {item.options[item.correctIndex] && (
                    <p className="mt-1 text-[#2F6F5E]">
                      정답: {item.options[item.correctIndex]}
                    </p>
                  )}
                  <p className="mt-1 leading-relaxed text-[#786B62]">{item.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {events.length === 0 ? (
            <div className="rounded-3xl border border-[#EDE6DB] bg-white p-8 text-center">
              <Gift className="mx-auto h-10 w-10 text-[#786B62]/40" />
              <p className="mt-2 text-sm font-bold text-[#2C2420]">
                현재 진행 중인 깜짝 이벤트가 없어요
              </p>
              <p className="mt-1 text-xs text-[#786B62]">
                선생님들을 위한 특별 이벤트가 열리면 여기에 표시됩니다!
              </p>
            </div>
          ) : (
            events.map((ev) => {
              const msg = eventMessage[ev.eventId];
              return (
                <div
                  key={ev.eventId}
                  className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF6E0] px-2.5 py-0.5 text-[11px] font-bold text-[#9A6300]">
                      <Sparkles className="h-3 w-3" />
                      {ev.type === 'CODE'
                        ? '비밀코드 이벤트'
                        : ev.type === 'TEXT'
                          ? ev.autoReward
                            ? '주관식 이벤트 · 즉시 지급'
                            : '주관식 이벤트 · 확인 후 지급'
                          : '보너스 퀴즈'}
                    </span>
                    <span className="font-extrabold text-[#D96B4F]">
                      +{formatCoins(ev.rewardCoins)}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-extrabold text-[#2C2420]">{ev.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#786B62]">{ev.description}</p>

                  {ev.maxParticipants > 0 && (
                    <p className="mt-1.5 text-[11px] font-semibold text-[#2F6F5E]">
                      참여 현황: {ev.participantCount} / {ev.maxParticipants}명
                    </p>
                  )}

                  {ev.participated ? (
                    ev.pendingApproval ? (
                      <div className="mt-4 rounded-2xl bg-[#FFF8E6] p-3 text-xs text-[#8A5A00]">
                        <p className="font-bold">접수 완료! 담당 교사 확인 후 코인이 지급됩니다.</p>
                        {ev.answerText && (
                          <p className="mt-1 text-[11px] text-[#786B62]">
                            내 제출 답변: <b className="text-[#2C2420]">{ev.answerText}</b>
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="mt-4 rounded-2xl bg-[#E6F4EF] p-3 text-xs font-bold text-[#1F5647]">
                        <p>
                          참여 완료!{' '}
                          {ev.earnedCoins > 0
                            ? `+${formatCoins(ev.earnedCoins)} 지급됨`
                            : '참여해 주셔서 감사합니다'}
                        </p>
                        {ev.type === 'TEXT' && ev.answerText && (
                          <p className="mt-1 text-[11px] font-medium text-[#2F6F5E]">
                            제출 답변: {ev.answerText}
                          </p>
                        )}
                      </div>
                    )
                  ) : ev.isFull ? (
                    <div className="mt-4 rounded-2xl bg-[#FAF7F2] p-3 text-xs font-bold text-[#786B62]">
                      선착순 인원이 마감되었습니다.
                    </div>
                  ) : ev.type === 'TEXT' ? (
                    <div className="mt-4 space-y-2">
                      {ev.question && (
                        <p className="text-xs font-bold text-[#2C2420]">{ev.question}</p>
                      )}
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <MessageSquareText className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#786B62]" />
                          <input
                            type="text"
                            maxLength={300}
                            value={eventCodes[ev.eventId] || ''}
                            onChange={(e) =>
                              setEventCodes((prev) => ({ ...prev, [ev.eventId]: e.target.value }))
                            }
                            placeholder={ev.question || '단답형 답변을 입력해 주세요'}
                            className="w-full rounded-xl border border-[#EDE6DB] bg-[#FAF7F2] py-2.5 pr-3 pl-9 text-xs text-[#2C2420] outline-none focus:border-[#E8A838]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={eventLoadingId === ev.eventId || !(eventCodes[ev.eventId] || '').trim()}
                          onClick={() => void handleParticipateEvent(ev)}
                          className="shrink-0 rounded-xl bg-[#E8A838] px-4 py-2.5 text-xs font-bold text-[#2C2420] hover:bg-[#D89726] disabled:opacity-50"
                        >
                          {ev.autoReward ? '제출 · 코인 받기' : '제출하기'}
                        </button>
                      </div>
                    </div>
                  ) : ev.type === 'CODE' ? (
                    <div className="mt-4 flex gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#786B62]" />
                        <input
                          type="text"
                          value={eventCodes[ev.eventId] || ''}
                          onChange={(e) =>
                            setEventCodes((prev) => ({ ...prev, [ev.eventId]: e.target.value }))
                          }
                          placeholder="비밀코드 입력"
                          className="w-full rounded-xl border border-[#EDE6DB] bg-[#FAF7F2] py-2.5 pr-3 pl-9 text-xs text-[#2C2420] outline-none focus:border-[#E8A838]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={eventLoadingId === ev.eventId}
                        onClick={() => void handleParticipateEvent(ev)}
                        className="shrink-0 rounded-xl bg-[#E8A838] px-4 py-2.5 text-xs font-bold text-[#2C2420] hover:bg-[#D89726] disabled:opacity-50"
                      >
                        코인 받기
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2">
                      <p className="text-sm font-bold text-[#2C2420]">{ev.question}</p>
                      {ev.options.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setEventSelections((prev) => ({ ...prev, [ev.eventId]: idx }))
                          }
                          className={`block w-full rounded-xl border p-2.5 text-left text-xs ${
                            eventSelections[ev.eventId] === idx
                              ? 'border-[#E8A838] bg-[#FFF8E6] font-bold'
                              : 'border-[#EDE6DB] bg-[#FAF7F2]/50'
                          }`}
                        >
                          {idx + 1}. {opt}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={
                          eventSelections[ev.eventId] === undefined ||
                          eventLoadingId === ev.eventId
                        }
                        onClick={() => void handleParticipateEvent(ev)}
                        className="mt-2 w-full rounded-xl bg-[#E8A838] py-2.5 text-xs font-bold text-[#2C2420] hover:bg-[#D89726] disabled:opacity-40"
                      >
                        정답 제출하고 코인 받기
                      </button>
                    </div>
                  )}

                  {msg && msg.text && (
                    <p
                      className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${
                        msg.ok ? 'bg-[#E6F4EF] text-[#1F5647]' : 'bg-[#FDECE8] text-[#A93D23]'
                      }`}
                    >
                      {msg.text}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
