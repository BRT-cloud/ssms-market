import { Edit3, Gift, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { AdminEvent } from '../../types';
import { formatCoins } from '../../utils/format';

const EMPTY_EVENT: Partial<AdminEvent> = {
  title: '',
  description: '',
  type: 'QUIZ',
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  secretCode: '',
  rewardCoins: 30,
  maxParticipants: 0,
  isActive: true,
};

export function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [editing, setEditing] = useState<Partial<AdminEvent> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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
            보너스 퀴즈나 교실 방문 비밀코드 이벤트를 열어 추가 코인을 지급할 수 있습니다.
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
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF6E0] px-2.5 py-0.5 text-[11px] font-bold text-[#9A6300]">
                  <Gift className="h-3 w-3" />
                  {ev.type === 'CODE' ? '비밀코드형' : '보너스 퀴즈형'}
                </span>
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

            <div className="mt-3 flex justify-end gap-1.5">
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

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#2C2420]">
                {editing.eventId ? '이벤트 수정' : '새 깜짝 이벤트 만들기'}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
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
                    onChange={(e) =>
                      setEditing({ ...editing, type: e.target.value as 'QUIZ' | 'CODE' })
                    }
                    className="w-full rounded-xl border border-[#EDE6DB] px-2.5 py-2 text-xs outline-none"
                  >
                    <option value="QUIZ">보너스 퀴즈</option>
                    <option value="CODE">비밀코드 입력</option>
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

              {editing.type === 'CODE' ? (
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
