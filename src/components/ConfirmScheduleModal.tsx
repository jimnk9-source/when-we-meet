import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { CalendarCheck2, Clock, MapPin, Trash2, X } from 'lucide-react';
import { useHistoryBackClose } from '../hooks/useHistoryBackClose';
import type { ConfirmedSchedule } from '../types/meeting';
import { formatConfirmedLabel } from '../utils/dateUtils';

interface ConfirmScheduleModalProps {
  isOpen: boolean;
  initialSchedule?: ConfirmedSchedule | null;
  defaultDate?: string | null;
  onClose: () => void;
  onSave: (schedule: ConfirmedSchedule | null) => Promise<void>;
}

export function ConfirmScheduleModal({
  isOpen,
  initialSchedule,
  defaultDate,
  onClose,
  onSave,
}: ConfirmScheduleModalProps) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [time, setTime] = useState('');
  const [place, setPlace] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const closeWithHistory = useHistoryBackClose(isOpen, 'confirmModalOpen', onClose);

  useEffect(() => {
    if (!isOpen) return;
    const baseStart = initialSchedule?.startDate ?? defaultDate ?? '';
    const baseEnd = initialSchedule?.endDate ?? baseStart;
    setStartDate(baseStart);
    setEndDate(baseEnd);
    setTime(initialSchedule?.time ?? '');
    setPlace(initialSchedule?.place ?? '');
    setError(null);
    setSaving(false);
  }, [isOpen, initialSchedule, defaultDate]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!startDate) {
      setError('시작 날짜를 선택해주세요.');
      return;
    }
    const finalEnd = endDate && endDate >= startDate ? endDate : startDate;
    try {
      setSaving(true);
      setError(null);
      await onSave({
        startDate,
        endDate: finalEnd,
        time: time.trim() || undefined,
        place: place.trim() || undefined,
      });
      closeWithHistory();
    } catch {
      setError('저장 중 문제가 발생했어요. 다시 시도해주세요.');
      setSaving(false);
    }
  };

  const handleClear = async () => {
    try {
      setSaving(true);
      setError(null);
      await onSave(null);
      closeWithHistory();
    } catch {
      setError('확정 취소 중 문제가 발생했어요.');
      setSaving(false);
    }
  };

  const previewLabel = startDate
    ? formatConfirmedLabel(startDate, endDate && endDate >= startDate ? endDate : startDate)
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
      onClick={closeWithHistory}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="일정 확정 설정"
        className="animate-sheet-up max-h-[88svh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] bg-[#FAFAF8] px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="h-5 w-5 text-[#16A34A]" />
            <h3 className="text-[1.15rem] font-bold tracking-[-0.02em] text-[#191918]">
              {initialSchedule ? '확정 일정 수정' : '일정 확정하기'}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeWithHistory}
            aria-label="닫기"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6B6963] transition hover:bg-[#ECE8E1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 기간 선택 */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="confirm-start-date"
                className="mb-1.5 block text-[0.82rem] font-semibold text-[#6B6963]"
              >
                시작 날짜
              </label>
              <input
                id="confirm-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setError(null);
                  setStartDate(next);
                  if (!endDate || endDate < next) {
                    setEndDate(next);
                  }
                }}
                className="h-11 w-full rounded-xl border border-[#E2DED6] bg-white px-3 text-[0.9rem] font-semibold text-[#191918] outline-none focus:border-[#16A34A]"
              />
            </div>
            <div>
              <label
                htmlFor="confirm-end-date"
                className="mb-1.5 block text-[0.82rem] font-semibold text-[#6B6963]"
              >
                종료 날짜
              </label>
              <input
                id="confirm-end-date"
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => {
                  setError(null);
                  setEndDate(e.target.value);
                }}
                className="h-11 w-full rounded-xl border border-[#E2DED6] bg-white px-3 text-[0.9rem] font-semibold text-[#191918] outline-none focus:border-[#16A34A]"
              />
            </div>
          </div>

          {previewLabel && (
            <div className="rounded-xl border border-[#86EFAC] bg-[#DCFCE7]/70 px-3 py-2 text-center text-[0.86rem] font-bold text-[#166534]">
              {previewLabel}
            </div>
          )}

          {/* 시간 */}
          <div>
            <label
              htmlFor="confirm-time"
              className="mb-1.5 flex items-center gap-1.5 text-[0.82rem] font-semibold text-[#6B6963]"
            >
              <Clock className="h-3.5 w-3.5 text-[#16A34A]" />
              모이는 시간 (선택)
            </label>
            <input
              id="confirm-time"
              type="text"
              maxLength={40}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="예: 오후 6시 30분"
              className="h-11 w-full rounded-xl border border-[#E2DED6] bg-white px-3.5 text-[0.94rem] font-medium text-[#191918] outline-none placeholder:text-[#B5B0A8] focus:border-[#16A34A]"
            />
          </div>

          {/* 장소 */}
          <div>
            <label
              htmlFor="confirm-place"
              className="mb-1.5 flex items-center gap-1.5 text-[0.82rem] font-semibold text-[#6B6963]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
              모이는 장소 (선택)
            </label>
            <input
              id="confirm-place"
              type="text"
              maxLength={60}
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="예: 강남역 10번 출구"
              className="h-11 w-full rounded-xl border border-[#E2DED6] bg-white px-3.5 text-[0.94rem] font-medium text-[#191918] outline-none placeholder:text-[#B5B0A8] focus:border-[#16A34A]"
            />
          </div>

          {error && (
            <p role="alert" className="text-[0.86rem] font-medium text-[#E5484D]">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="h-12 w-full cursor-pointer rounded-2xl bg-[#16A34A] text-[0.98rem] font-bold text-white shadow-[0_6px_18px_rgba(22,163,74,0.22)] transition hover:bg-[#15803D] active:scale-[0.98] disabled:opacity-60"
            >
              {saving ? '저장 중...' : '확정 저장'}
            </button>

            {initialSchedule && (
              <button
                type="button"
                disabled={saving}
                onClick={handleClear}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[#F2EFEA] text-[0.88rem] font-semibold text-[#E5484D] transition hover:bg-[#FDECEC] disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                확정 취소
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
