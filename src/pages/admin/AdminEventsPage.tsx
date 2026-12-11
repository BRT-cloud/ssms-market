import { CheckCircle2, ClipboardList, Edit3, Gift, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { AdminEvent, AdminEventSubmission, EventType } from '../../types';
import { formatCoins, formatDateTime } from '../../utils/format';

const EMPTY_EVENT: Partial<AdminEvent> = {
  title: '',
  description: '',
  type: 'QUIZ',
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  secretCode: 'MANUAL',
  rewardCoins: 30,
  maxParticipants: 0,
  isActive: true,
};

export function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [editing, setEditing] = useState<Partial<AdminEvent> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // 참여 응답 확인 & 승인 모달 상태
  const [submissionEvent, setSubmissionEvent] = useState<AdminEvent | null>(null);
  const [submissions, setSubmissions] = useState<AdminEventSubmission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [subError, setSubError] = useState('');

  const load = async () => {
    try {
      const list = await api.listAdminEvents();
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : '이벤트 목록을 불러오지 못했습니다.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setSaving(true);
    try {
      await api.saveEvent(editing);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (eventId: string) => {
    if (!window.confirm('이 이벤트를 삭제할까요?')) return;
    setError('');
    try {
      await api.deleteEvent(eventId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '이벤트 삭제에 실패했습니다.');
    }
  };

  const openSubmissions = async (ev: AdminEvent) => {
    setSubmissionEvent(ev);
    setSubmissions([]);
    setSubError('');
    setLoadingSubs(true);
    try {
      const list = await api.listEventSubmissions(ev.eventId);
      setSubmissions(list);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : '응답 목록을 불러오지 못했습니다.');
    } finally {
      setLoadingSubs(false);
    }
  };

  const handleApprove = async (logId: string) => {
    if (!submissionEvent) return;
    setApprovingId(logId);
    setSubError('');
    try {
      await api.approveEventSubmission(logId);
      const [nextSubs] = await Promise.all([
        api.listEventSubmissions(submissionEvent.eventId),
        load(),
      ]);
      setSubmissions(nextSubs);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : '승인 처리에 실패했습니다.');
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {error && !editing && (
        <div className="rounded-2xl bg-[#FDECE8] px-4 py-3 text-xs font-semibold text-[#A93D23]">
          {error}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#2C2420]">깜짝 이벤트 관리</h1>
          <p className="text-xs text-[#786B62]">
            보너스 퀴즈, 비밀코드, 또는 주관식(단답형) 이벤트를 열어 추가 코인을 지급할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setEditing({ ...EMPTY_EVENT, options: ['', '', '', ''] });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8A838] px-4 py-2 text-xs font-bold text-[#2C2420] hover:bg-[#D89726]"
        >
          <Plus className="h-4 w-4" />
          새 깜짝 이벤트
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {events.map((ev) => (
          <div
            key={ev.eventId}
            className="rounded-3xl border border-[#EDE6DB] bg-white p-5 shadow-2xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF6E0] px-2.5 py-0.5 text-[11px] font-bold text-[#9A6300]">
                  <Gift className="h-3 w-3" />
                  {ev.type === 'CODE'
                    ? '비밀코드형'
                    : ev.type === 'TEXT'
                      ? '주관식(단답형)'
                      : '보너스 퀴즈형'}
                </span>
                {ev.type === 'TEXT' && (ev.pendingCount || 0) > 0 && (
                  <span className="rounded-full bg-[#FDECE8] px-2.5 py-0.5 text-[11px] font-bold text-[#D96B4F]">
                    승인 대기 {ev.pendingCount}건
                  </span>
                )}
                {!ev.isActive && (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-500">
                    종료됨
                  </span>
                )}
              </div>
              <span className="text-sm font-black text-[#D96B4F]">
                +{formatCoins(ev.rewardCoins)}
              </span>
            </div>

            <h3 className="mt-2 text-base font-extrabold text-[#2C2420]">{ev.title}</h3>
            <p className="mt-1 text-xs text-[#786B62]">{ev.description}</p>

            <div className="mt-3 rounded-xl bg-[#FAF7F2] p-3 text-xs">
              {ev.type === 'CODE' ? (
                <p>
                  비밀코드: <b className="text-[#2F6F5E]">{ev.secretCode}</b>
                </p>
              ) : ev.type === 'TEXT' ? (
                <p>
                  지급 방식:{' '}
                  <b className="text-[#2F6F5E]">
                    {ev.secretCode === 'AUTO' ? '제출 즉시 자동 지급' : '관리자 확인 후 지급'}
                  </b>
                  {ev.question && <span className="block text-[#786B62]">안내: {ev.question}</span>}
                </p>
              ) : (
                <p>
                  문제: <b>{ev.question}</b> (정답: {ev.correctIndex + 1}번)
                </p>
              )}
              <p className="mt-1 text-[11px] text-[#786B62]">
                참여자 {ev.participantCount}명
                {ev.maxParticipants > 0 ? ` / 선착순 ${ev.maxParticipants}명` : ' (인원 무제한)'}
              </p>
            </div>

            <div className="mt-3 flex flex-wrap justify-end gap-1.5">
              <button
                type="button"
                onClick={() => void openSubmissions(ev)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2F6F5E]/30 bg-[#E6F4EF]/60 px-3 py-1.5 text-xs font-bold text-[#2F6F5E] hover:bg-[#E6F4EF]"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                응답 확인 ({ev.participantCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  const padded = [...ev.options];
                  while (padded.length < 4) padded.push('');
                  setEditing({ ...ev, options: padded });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#EDE6DB] px-3 py-1.5 text-xs font-semibold text-[#786B62] hover:bg-[#FAF7F2]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                수정
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(ev.eventId)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#EDE6DB] px-3 py-1.5 text-xs font-semibold text-[#A93D23] hover:bg-[#FDECE8]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                삭제
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 참여 응답 확인 & 코인 승인 모달 */}
      {submissionEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#2C2420]">
                  참여 응답 확인 · {submissionEvent.title}
                </h3>
                <p className="text-xs text-[#786B62]">
                  승인 시 +{formatCoins(submissionEvent.rewardCoins)}가 즉시 적립됩니다.
                </p>
              </div>
              <button type="button" onClick={() => setSubmissionEvent(null)} aria-label="닫기">
                <X className="h-5 w-5 text-[#786B62]" />
              </button>
            </div>

            {subError && (
              <p className="mb-3 rounded-xl bg-[#FDECE8] px-3 py-2 text-xs text-[#A93D23]">
                {subError}
              </p>
            )}

            {loadingSubs ? (
              <p className="py-8 text-center text-xs text-[#786B62]">응답을 불러오는 중...</p>
            ) : submissions.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#786B62]">아직 참여한 선생님이 없습니다.</p>
            ) : (
              <div className="space-y-2.5">
                {submissions.map((sub) => {
                  const isPaid = sub.earnedCoins > 0 || sub.isCorrect;
                  return (
                    <div
                      key={sub.logId}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#EDE6DB] bg-[#FAF7F2] p-3.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold text-[#2C2420]">
                          {sub.userName} 선생님
                          {sub.department && (
                            <span className="ml-1 font-normal text-[#786B62]">
                              ({sub.department})
                            </span>
                          )}
                        </p>
                        {sub.answerText && (
                          <p className="mt-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-[#2C2420]">
                            답변: {sub.answerText}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-[#786B62]">
                          {formatDateTime(sub.participatedAt)}
                        </p>
                      </div>

                      {isPaid ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#E6F4EF] px-3 py-1.5 text-xs font-bold text-[#2F6F5E]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {sub.earnedCoins > 0 ? `+${formatCoins(sub.earnedCoins)}` : '완료'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={approvingId === sub.logId}
                          onClick={() => void handleApprove(sub.logId)}
                          className="shrink-0 rounded-xl bg-[#D96B4F] px-3 py-2 text-xs font-bold text-white hover:bg-[#C0563B] disabled:opacity-50"
                        >
                          {approvingId === sub.logId
                            ? '지급 중...'
                            : `+${formatCoins(submissionEvent.rewardCoins)} 지급`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 이벤트 생성/수정 모달 */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#2C2420]">
                {editing.eventId ? '이벤트 수정' : '새 깜짝 이벤트 만들기'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="닫기">
                <X className="h-5 w-5 text-[#786B62]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold">이벤트 제목 *</label>
                <input
                  type="text"
                  required
                  value={editing.title || ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">안내 설명</label>
                <textarea
                  rows={2}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">유형</label>
                  <select
                    value={editing.type || 'QUIZ'}
                    onChange={(e) => {
                      const nextType = e.target.value as EventType;
                      setEditing({
                        ...editing,
                        type: nextType,
                        secretCode:
                          nextType === 'TEXT'
                            ? editing.secretCode === 'AUTO'
                              ? 'AUTO'
                              : 'MANUAL'
                            : editing.secretCode === 'MANUAL' || editing.secretCode === 'AUTO'
                              ? ''
                              : editing.secretCode,
                      });
                    }}
                    className="w-full rounded-xl border border-[#EDE6DB] px-2.5 py-2 text-xs outline-none"
                  >
                    <option value="QUIZ">보너스 퀴즈</option>
                    <option value="CODE">비밀코드 입력</option>
                    <option value="TEXT">주관식(단답형)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">지급 코인</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.rewardCoins ?? 30}
                    onChange={(e) =>
                      setEditing({ ...editing, rewardCoins: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">선착순 (0=무제한)</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.maxParticipants ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, maxParticipants: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                  />
                </div>
              </div>

              {editing.type === 'TEXT' ? (
                <div className="space-y-3 rounded-2xl bg-[#FAF7F2] p-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold">입력창 안내 문구 (선택)</label>
                    <input
                      type="text"
                      value={editing.question || ''}
                      onChange={(e) => setEditing({ ...editing, question: e.target.value })}
                      placeholder="예: 홍보하신 선생님의 성함을 적어주세요"
                      className="w-full rounded-xl border border-[#EDE6DB] bg-white px-3 py-2 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold">코인 지급 방식</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, secretCode: 'MANUAL' })}
                        className={`rounded-xl border p-2.5 text-left text-xs transition ${
                          editing.secretCode !== 'AUTO'
                            ? 'border-[#2F6F5E] bg-[#E6F4EF] font-bold text-[#1F5647]'
                            : 'border-[#EDE6DB] bg-white text-[#786B62]'
                        }`}
                      >
                        <p>관리자 확인 후 지급</p>
                        <p className="mt-0.5 text-[11px] font-normal opacity-80">
                          추천인·홍보 확인 후 원클릭 입금
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, secretCode: 'AUTO' })}
                        className={`rounded-xl border p-2.5 text-left text-xs transition ${
                          editing.secretCode === 'AUTO'
                            ? 'border-[#E8A838] bg-[#FFF8E6] font-bold text-[#8A5A00]'
                            : 'border-[#EDE6DB] bg-white text-[#786B62]'
                        }`}
                      >
                        <p>제출 즉시 자동 지급</p>
                        <p className="mt-0.5 text-[11px] font-normal opacity-80">
                          응원 한마디·간단 설문용
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              ) : editing.type === 'CODE' ? (
                <div>
                  <label className="mb-1 block text-xs font-bold">비밀코드 *</label>
                  <input
                    type="text"
                    value={editing.secretCode || ''}
                    onChange={(e) => setEditing({ ...editing, secretCode: e.target.value })}
                    placeholder="예: 함께해요"
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">이벤트 퀴즈 질문 *</label>
                    <input
                      type="text"
                      value={editing.question || ''}
                      onChange={(e) => setEditing({ ...editing, question: e.target.value })}
                      className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                    />
                  </div>
                  {(editing.options || ['', '', '', '']).map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="evCorrect"
                        checked={editing.correctIndex === idx}
                        onChange={() => setEditing({ ...editing, correctIndex: idx })}
                      />
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...(editing.options || [])];
                          next[idx] = e.target.value;
                          setEditing({ ...editing, options: next });
                        }}
                        placeholder={`보기 ${idx + 1}`}
                        className="flex-1 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={editing.isActive !== false}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                />
                이벤트 활성화
              </label>

              {error && (
                <p className="rounded-xl bg-[#FDECE8] px-3 py-2 text-xs text-[#A93D23]">{error}</p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="flex-1 rounded-xl border border-[#EDE6DB] py-2.5 text-xs font-bold text-[#786B62]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-[#E8A838] py-2.5 text-xs font-bold text-[#2C2420]"
                >
                  {saving ? '저장 중...' : '저장하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
