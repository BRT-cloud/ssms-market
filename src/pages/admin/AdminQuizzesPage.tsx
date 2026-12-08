import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { AdminQuiz } from '../../types';
import { formatCoins } from '../../utils/format';

const EMPTY_QUIZ: Partial<AdminQuiz> = {
  category: '올바른 용어',
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
  rewardCoins: 10,
  isActive: true,
};

export function AdminQuizzesPage() {
  const [quizzes, setQuizzes] = useState<AdminQuiz[]>([]);
  const [editing, setEditing] = useState<Partial<AdminQuiz> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const list = await api.listAdminQuizzes();
      setQuizzes(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : '퀴즈 목록을 불러오지 못했습니다.');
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
      await api.saveQuiz(editing);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (quizId: string) => {
    if (!window.confirm('이 퀴즈를 삭제할까요?')) return;
    setError('');
    try {
      await api.deleteQuiz(quizId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '퀴즈 삭제에 실패했습니다.');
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
          <h1 className="text-xl font-extrabold text-[#2C2420]">장애인식개선 퀴즈 관리</h1>
          <p className="text-xs text-[#786B62]">
            등록된 활성 퀴즈 중에서 매일 선생님마다 3문제가 출제됩니다. (현재 {quizzes.length}문제)
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setEditing({ ...EMPTY_QUIZ, options: ['', '', '', ''] });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#D96B4F] px-4 py-2 text-xs font-bold text-white hover:bg-[#C0563B]"
        >
          <Plus className="h-4 w-4" />
          새 퀴즈 추가
        </button>
      </div>

      <div className="space-y-2.5">
        {quizzes.map((q) => (
          <div
            key={q.quizId}
            className="rounded-2xl border border-[#EDE6DB] bg-white p-4 shadow-2xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-bold text-[#D96B4F]">
                    {q.category}
                  </span>
                  <span className="text-xs font-extrabold text-[#9A6300]">
                    +{formatCoins(q.rewardCoins)}
                  </span>
                  {!q.isActive && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-500">
                      비활성
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-[#2C2420]">{q.question}</p>
                <p className="text-xs text-[#2F6F5E]">
                  정답: {q.correctIndex + 1}번 ({q.options[q.correctIndex]})
                </p>
                {q.explanation && (
                  <p className="text-xs text-[#786B62]">해설: {q.explanation}</p>
                )}
              </div>

              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    const padded = [...q.options];
                    while (padded.length < 4) padded.push('');
                    setEditing({ ...q, options: padded });
                  }}
                  className="rounded-lg border border-[#EDE6DB] p-2 text-[#786B62] hover:bg-[#FAF7F2]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(q.quizId)}
                  className="rounded-lg border border-[#EDE6DB] p-2 text-[#A93D23] hover:bg-[#FDECE8]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#2C2420]">
                {editing.quizId ? '퀴즈 수정' : '새 장애인식개선 퀴즈'}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-5 w-5 text-[#786B62]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">카테고리</label>
                  <input
                    type="text"
                    value={editing.category || ''}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    placeholder="예: 올바른 용어"
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">정답 지급 코인</label>
                  <input
                    type="number"
                    min={1}
                    value={editing.rewardCoins ?? 10}
                    onChange={(e) =>
                      setEditing({ ...editing, rewardCoins: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">질문 *</label>
                <textarea
                  rows={2}
                  required
                  value={editing.question || ''}
                  onChange={(e) => setEditing({ ...editing, question: e.target.value })}
                  className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold">보기 (라디오 버튼으로 정답 선택)</label>
                {(editing.options || ['', '', '', '']).map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctIndex"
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
                      placeholder={`보기 ${idx + 1}${idx < 2 ? ' (필수)' : ' (선택)'}`}
                      className="flex-1 rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">정답 해설</label>
                <textarea
                  rows={3}
                  value={editing.explanation || ''}
                  onChange={(e) => setEditing({ ...editing, explanation: e.target.value })}
                  placeholder="선생님들이 풀고 나서 읽을 따뜻한 인식개선 해설을 적어주세요"
                  className="w-full rounded-xl border border-[#EDE6DB] px-3 py-2 text-xs outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={editing.isActive !== false}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                />
                출제 활성화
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
                  className="flex-1 rounded-xl bg-[#D96B4F] py-2.5 text-xs font-bold text-white"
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
