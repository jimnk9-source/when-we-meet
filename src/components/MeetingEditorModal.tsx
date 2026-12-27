import { useEffect, useState, type FormEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, Trash2, Users, X } from 'lucide-react';
import { useHistoryBackClose } from '../hooks/useHistoryBackClose';
import type { Meeting, MeetingInput, YearMonth } from '../types/meeting';
import { formatMonthLabel, sortMonths, toYearMonth } from '../utils/dateUtils';

interface MeetingEditorModalProps {
  isOpen: boolean;
  initialMeeting: Meeting | null;
  allowedMembers: string[];
  onClose: () => void;
  onSave: (input: MeetingInput, meetingId?: string) => Promise<void>;
  onDelete?: (meetingId: string) => Promise<void>;
}

export function MeetingEditorModal({
  isOpen,
  initialMeeting,
  allowedMembers,
  onClose,
  onSave,
  onDelete,
}: MeetingEditorModalProps) {
  const defaultYear = new Date().getFullYear();
  const [title, setTitle] = useState('');
  const [selectedMonths, setSelectedMonths] = useState<YearMonth[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [viewYear, setViewYear] = useState(defaultYear);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const closeWithHistory = useHistoryBackClose(isOpen, 'meetingEditorOpen', onClose);

  useEffect(() => {
    if (!isOpen) return;
    if (initialMeeting) {
      setTitle(initialMeeting.title);
      setSelectedMonths(sortMonths(initialMeeting.months));
      const initialMembers =
        initialMeeting.members && initialMeeting.members.length > 0
          ? initialMeeting.members.filter((m) => allowedMembers.includes(m))
          : [...allowedMembers];
      setSelectedMembers(initialMembers);
      const firstYear = initialMeeting.months[0]
        ? Number(initialMeeting.months[0].split('-')[0])
        : defaultYear;
      setViewYear(firstYear);
    } else {
      setTitle('');
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      setSelectedMonths([toYearMonth(next.getFullYear(), next.getMonth() + 1)]);
      setSelectedMembers([...allowedMembers]);
      setViewYear(next.getFullYear());
    }
    setError(null);
    setSaving(false);
    setConfirmDelete(false);
  }, [isOpen, initialMeeting, allowedMembers, defaultYear]);

  if (!isOpen) return null;

  const toggleMonth = (month: number) => {
    const ym = toYearMonth(viewYear, month);
    setError(null);
    setSelectedMonths((prev) =>
      prev.includes(ym) ? prev.filter((item) => item !== ym) : sortMonths([...prev, ym])
    );
  };

  const toggleMember = (name: string) => {
    setError(null);
    setSelectedMembers((prev) =>
      prev.includes(name) ? prev.filter((m) => m !== name) : [...prev, name]
    );
  };

  const allMembersSelected =
    allowedMembers.length > 0 && selectedMembers.length === allowedMembers.length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('만남 이름을 입력해주세요.');
      return;
    }
    if (selectedMonths.length === 0) {
      setError('캘린더에 표시할 달을 최소 1개 선택해주세요.');
      return;
    }
    if (allowedMembers.length > 0 && selectedMembers.length === 0) {
      setError('이 모임에 참여할 인원을 최소 1명 선택해주세요.');
      return;
    }
    try {
      setSaving(true);
      await onSave(
        {
          title: title.trim(),
          months: selectedMonths,
          members: selectedMembers,
        },
        initialMeeting?.id
      );
      closeWithHistory();
    } catch {
      setError('저장 중 문제가 발생했어요. 다시 시도해주세요.');
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialMeeting || !onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      setSaving(true);
      await onDelete(initialMeeting.id);
      closeWithHistory();
    } catch {
      setError('삭제 중 문제가 발생했어요.');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
      onClick={closeWithHistory}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={initialMeeting ? '만남 설정' : '새 만남 추가'}
        className="animate-sheet-up max-h-[88svh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] bg-[#FAFAF8] px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4">
          <h3 className="text-[1.2rem] font-bold tracking-[-0.02em] text-[#191918]">
            {initialMeeting ? '만남 설정' : '새 만남 추가'}
          </h3>
          <button
            type="button"
            onClick={closeWithHistory}
            aria-label="닫기"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6B6963] transition hover:bg-[#ECE8E1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 만남 이름 */}
          <div>
            <label htmlFor="meeting-title" className="mb-1.5 block text-[0.85rem] font-semibold text-[#6B6963]">
              만남 이름
            </label>
            <input
              id="meeting-title"
              type="text"
              value={title}
              onChange={(e) => {
                setError(null);
                setTitle(e.target.value);
              }}
              placeholder="예: 신년 모임, 여름 여행"
              maxLength={30}
              className="h-12 w-full rounded-xl border border-[#E2DED6] bg-white px-4 text-[1rem] font-medium text-[#191918] outline-none transition placeholder:text-[#B5B0A8] focus:border-[#191918]"
            />
          </div>

          {/* 캘린더 표시 월 선택 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[0.85rem] font-semibold text-[#6B6963]">표시할 달 선택</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y - 1)}
                  aria-label="이전 연도"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6B6963] hover:bg-[#ECE8E1]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[54px] text-center text-[0.95rem] font-bold tabular-nums text-[#191918]">
                  {viewYear}년
                </span>
                <button
                  type="button"
                  onClick={() => setViewYear((y) => y + 1)}
                  aria-label="다음 연도"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6B6963] hover:bg-[#ECE8E1]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((month) => {
                const ym = toYearMonth(viewYear, month);
                const active = selectedMonths.includes(ym);
                return (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => toggleMonth(month)}
                    className={`h-11 cursor-pointer rounded-xl text-[0.92rem] font-semibold transition active:scale-95 ${
                      active
                        ? 'bg-[#FF5A36] text-white shadow-[0_2px_8px_rgba(255,90,54,0.28)]'
                        : 'border border-[#E7E3DC] bg-white text-[#3F3E3A] hover:border-[#CFC9BE]'
                    }`}
                  >
                    {month}월
                  </button>
                );
              })}
            </div>

            {/* 선택된 달 요약 */}
            {selectedMonths.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedMonths.map((ym) => (
                  <span
                    key={ym}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FFF0EC] px-2.5 py-1 text-[0.76rem] font-semibold text-[#D64424]"
                  >
                    {formatMonthLabel(ym)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 참여 인원 선택 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[0.85rem] font-semibold text-[#6B6963]">
                <Users className="h-4 w-4 text-[#16A34A]" />
                참여 인원
                <span className="text-[#16A34A] tabular-nums">
                  {selectedMembers.length}/{allowedMembers.length}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSelectedMembers(allMembersSelected ? [] : [...allowedMembers]);
                }}
                className="cursor-pointer rounded-full bg-[#F0EDE7] px-2.5 py-1 text-[0.74rem] font-semibold text-[#6B6963] transition hover:bg-[#E7E3DC] hover:text-[#191918]"
              >
                {allMembersSelected ? '전체 해제' : '전체 선택'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allowedMembers.map((name) => {
                const active = selectedMembers.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleMember(name)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-[0.84rem] font-semibold transition active:scale-95 ${
                      active
                        ? 'bg-[#DCFCE7] text-[#166534] ring-1 ring-[#86EFAC]'
                        : 'border border-[#E7E3DC] bg-white text-[#8A867E] hover:border-[#CFC9BE]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    {name}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[0.75rem] text-[#8A867E]">
              선택되지 않은 사람에게는 이 모임이 보이지 않아요.
            </p>
          </div>

          {error && (
            <p role="alert" className="text-[0.88rem] font-medium text-[#E5484D]">
              {error}
            </p>
          )}

          {/* 액션 버튼 */}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="h-13 w-full cursor-pointer rounded-2xl bg-[#191918] text-[1rem] font-semibold text-white transition hover:bg-[#2c2c2a] disabled:opacity-60"
            >
              {saving ? '저장 중...' : initialMeeting ? '변경사항 저장' : '만남 만들기'}
            </button>

            {initialMeeting && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className={`flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl text-[0.92rem] font-semibold transition ${
                  confirmDelete
                    ? 'bg-[#E5484D] text-white'
                    : 'bg-[#F2EFEA] text-[#E5484D] hover:bg-[#FDECEC]'
                }`}
              >
                <Trash2 className="h-4 w-4" />
                {confirmDelete ? '한 번 더 누르면 삭제됩니다' : '이 만남 삭제'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
