import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarCog,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  X,
} from 'lucide-react';
import { ConfirmScheduleModal } from './ConfirmScheduleModal';
import type { ConfirmedSchedule, Meeting, UserSession, YearMonth } from '../types/meeting';
import {
  WEEKDAYS_KO,
  addDaysToDateStr,
  formatConfirmedLabel,
  formatDateRangeKo,
  formatFullDateKo,
  formatMonthLabel,
  formatShortMonthLabel,
  getDatesBetween,
  getMonthCalendarCells,
  getTodayDateStr,
  groupConsecutiveDates,
  sortMonths,
} from '../utils/dateUtils';

interface CalendarScreenProps {
  user: UserSession;
  meeting: Meeting;
  allowedMembers: string[];
  onBack: () => void;
  onEditMeeting: () => void;
  onSaveAvailability: (dates: string[]) => Promise<void>;
  onSaveConfirmedSchedule: (schedule: ConfirmedSchedule | null) => Promise<void>;
}

type ViewMode = 'select' | 'result';

export function CalendarScreen({
  user,
  meeting,
  allowedMembers,
  onBack,
  onEditMeeting,
  onSaveAvailability,
  onSaveConfirmedSchedule,
}: CalendarScreenProps) {
  const months = useMemo(() => sortMonths(meeting.months), [meeting.months]);
  const [activeMonth, setActiveMonth] = useState<'all' | YearMonth>('all');
  const [mode, setMode] = useState<ViewMode>(() =>
    Object.prototype.hasOwnProperty.call(meeting.availability, user.name)
      ? 'result'
      : 'select'
  );
  const [selectedDates, setSelectedDates] = useState<Set<string>>(
    () => new Set(meeting.availability[user.name] ?? [])
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const [filterMember, setFilterMember] = useState<string | null>(null);
  const [minMemberFilter, setMinMemberFilter] = useState<'all' | number>('all');
  const [minFilterMenuOpen, setMinFilterMenuOpen] = useState(false);
  const minFilterMenuRef = useRef<HTMLDivElement | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmDefaultDate, setConfirmDefaultDate] = useState<string | null>(null);
  const confirmed = meeting.confirmedSchedule ?? null;
  const [sheetEntered, setSheetEntered] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);

  // 날짜 길게 누르고 드래그 선택 상태
  const longPressTimerRef = useRef<number | null>(null);
  const dragSelectActiveRef = useRef(false);
  const dragModeRef = useRef<'add' | 'remove'>('add');
  const dragAnchorDateRef = useRef<string | null>(null);
  const dragBaseSetRef = useRef<Set<string>>(new Set());
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);
  const selectedDatesRef = useRef<Set<string>>(selectedDates);
  selectedDatesRef.current = selectedDates;

  // 결과 보기 모드 가로 스와이프 캘린더용 (모바일 터치 + PC 마우스 드래그 지원)
  const [resultMonthIdx, setResultMonthIdx] = useState(0);
  const [carouselDragX, setCarouselDragX] = useState(0);
  const [isDraggingCarousel, setIsDraggingCarousel] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const swipeAxisRef = useRef<'x' | 'y' | null>(null);
  const suppressCarouselClickRef = useRef(false);

  const todayStr = getTodayDateStr();

  // meeting 변경 또는 달 목록 축소 시 인덱스 보정
  useEffect(() => {
    setResultMonthIdx((prev) => (prev >= months.length ? 0 : prev));
  }, [meeting.id, months.length]);

  const scrollToResultMonth = (idx: number) => {
    const clamped = Math.max(0, Math.min(months.length - 1, idx));
    setCarouselDragX(0);
    setIsDraggingCarousel(false);
    setResultMonthIdx(clamped);
  };

  const handleCarouselPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (mode !== 'result' || months.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressCarouselClickRef.current = false;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    swipeAxisRef.current = null;
  };

  const handleCarouselPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || mode !== 'result' || months.length <= 1) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!swipeAxisRef.current) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        swipeAxisRef.current = 'y';
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        swipeAxisRef.current = 'x';
        setIsDraggingCarousel(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      } else {
        return;
      }
    }

    if (swipeAxisRef.current !== 'x') return;

    const atStart = resultMonthIdx === 0 && dx > 0;
    const atEnd = resultMonthIdx === months.length - 1 && dx < 0;
    setCarouselDragX(atStart || atEnd ? dx * 0.28 : dx);
  };

  const handleCarouselPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    const axis = swipeAxisRef.current;
    swipeStartRef.current = null;
    swipeAxisRef.current = null;

    if (axis !== 'x' || !start) return;

    const dx = e.clientX - start.x;
    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = dx / elapsed;

    let nextIdx = resultMonthIdx;
    if (dx < -55 || velocity < -0.35) {
      nextIdx = Math.min(months.length - 1, resultMonthIdx + 1);
    } else if (dx > 55 || velocity > 0.35) {
      nextIdx = Math.max(0, resultMonthIdx - 1);
    }

    suppressCarouselClickRef.current = true;
    setIsDraggingCarousel(false);
    setCarouselDragX(0);
    setResultMonthIdx(nextIdx);
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragSelectActiveRef.current) {
        if (dragStartPosRef.current) {
          const dx = e.clientX - dragStartPosRef.current.x;
          const dy = e.clientY - dragStartPosRef.current.y;
          if (Math.hypot(dx, dy) > 10) {
            clearLongPressTimer();
            dragStartPosRef.current = null;
          }
        }
        return;
      }

      const anchor = dragAnchorDateRef.current;
      if (!anchor) return;
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const targetDate = el?.closest<HTMLElement>('[data-select-date]')?.dataset.selectDate;
      if (!targetDate) return;

      const range = getDatesBetween(anchor, targetDate);
      const next = new Set(dragBaseSetRef.current);
      if (dragModeRef.current === 'remove') {
        for (const d of range) {
          next.delete(d);
        }
      } else {
        for (const d of range) {
          next.add(d);
        }
      }
      setSaveError(null);
      setSelectedDates(next);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (dragSelectActiveRef.current) {
        e.preventDefault();
      }
    };

    const handlePointerEnd = () => {
      clearLongPressTimer();
      dragStartPosRef.current = null;
      if (dragSelectActiveRef.current) {
        dragSelectActiveRef.current = false;
        dragAnchorDateRef.current = null;
        suppressNextClickRef.current = true;
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      clearLongPressTimer();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  const handleDatePointerDown = (dateStr: string, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    suppressNextClickRef.current = false;
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      const mode: 'add' | 'remove' = selectedDatesRef.current.has(dateStr) ? 'remove' : 'add';
      dragSelectActiveRef.current = true;
      dragModeRef.current = mode;
      dragAnchorDateRef.current = dateStr;
      dragBaseSetRef.current = new Set(selectedDatesRef.current);
      const next = new Set(selectedDatesRef.current);
      if (mode === 'remove') {
        next.delete(dateStr);
      } else {
        next.add(dateStr);
      }
      setSaveError(null);
      setSelectedDates(next);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
    }, 220);
  };

  const dismissDateSheetUI = () => {
    setSheetEntered(false);
    setSheetDragY(0);
    setIsDraggingSheet(false);
    dragStartYRef.current = null;
    window.setTimeout(() => {
      setFocusedDate(null);
    }, 180);
  };

  useEffect(() => {
    if (!focusedDate) {
      setSheetEntered(false);
      return;
    }
    if (!window.history.state?.dateSheetOpen) {
      window.history.pushState(
        { ...(window.history.state ?? {}), dateSheetOpen: true },
        ''
      );
    }
    const raf = window.requestAnimationFrame(() => {
      setSheetEntered(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [focusedDate]);

  // 바텀시트가 열려 있을 때 뒤로가기(모바일/브라우저) 누르면 시트만 먼저 닫기
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (focusedDate && !event.state?.dateSheetOpen) {
        dismissDateSheetUI();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [focusedDate]);

  const closeDateSheet = () => {
    if (window.history.state?.dateSheetOpen) {
      window.history.back();
    } else {
      dismissDateSheetUI();
    }
  };

  const handleSheetPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    setIsDraggingSheet(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSheetPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const deltaY = e.clientY - dragStartYRef.current;
    setSheetDragY(deltaY > 0 ? deltaY : 0);
  };

  const handleSheetPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const deltaY = e.clientY - dragStartYRef.current;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = deltaY / elapsed;

    dragStartYRef.current = null;
    setIsDraggingSheet(false);

    // 일정 거리 이상 내리거나 빠르게 아래로 스와이프하면 닫기
    if (deltaY > 85 || velocity > 0.55) {
      closeDateSheet();
    } else {
      setSheetDragY(0);
    }
  };

  // 다른 탭/기기에서 내 저장 날짜가 업데이트되거나 다른 만남으로 전환 시 동기화
  useEffect(() => {
    setSelectedDates(new Set(meeting.availability[user.name] ?? []));
  }, [meeting.id, meeting.availability, user.name]);

  const visibleMonths =
    activeMonth === 'all' || !months.includes(activeMonth) ? months : [activeMonth];

  // 이 모임에 지정된 참여 인원 (미지정 시 전체 인원)
  const meetingMembers = useMemo(() => {
    if (meeting.members && meeting.members.length > 0) {
      return meeting.members;
    }
    return allowedMembers;
  }, [meeting.members, allowedMembers]);

  // 참여한 멤버 목록 및 날짜별 가능한 멤버 매핑 (이 모임 인원 기준)
  const respondedMembers = useMemo(
    () =>
      Object.keys(meeting.availability).filter((name) =>
        meetingMembers.includes(name)
      ),
    [meeting.availability, meetingMembers]
  );

  const pendingMembers = useMemo(
    () => meetingMembers.filter((name) => !respondedMembers.includes(name)),
    [meetingMembers, respondedMembers]
  );

  // 인원 필터 선택지: 모임 인원수를 최대 기준으로 최대 4개('모두', N-1, N-2, N-3), 1명 제외
  const minFilterOptions = useMemo(() => {
    const total = meetingMembers.length;
    const opts: { value: 'all' | number; label: string }[] = [
      { value: 'all', label: '모두' },
    ];
    for (let i = 1; i <= 3; i++) {
      const count = total - i;
      if (count >= 2) {
        opts.push({ value: count, label: `${count}명` });
      }
    }
    return opts;
  }, [meetingMembers.length]);

  useEffect(() => {
    if (
      minMemberFilter !== 'all' &&
      !minFilterOptions.some((opt) => opt.value === minMemberFilter)
    ) {
      setMinMemberFilter('all');
    }
  }, [minMemberFilter, minFilterOptions]);

  const allowedDateSet = useMemo(() => new Set(months), [months]);

  const dateToMembers = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const member of respondedMembers) {
      const dates = meeting.availability[member] ?? [];
      for (const dateStr of dates) {
        const ym = dateStr.slice(0, 7) as YearMonth;
        if (!allowedDateSet.has(ym)) continue;
        const list = map.get(dateStr) ?? [];
        list.push(member);
        map.set(dateStr, list);
      }
    }
    return map;
  }, [meeting.availability, respondedMembers, allowedDateSet]);

  // 필터링된 친구가 없어지면 자동 해제
  useEffect(() => {
    if (filterMember && !respondedMembers.includes(filterMember)) {
      setFilterMember(null);
    }
  }, [filterMember, respondedMembers]);

  const filteredMemberDates = useMemo(() => {
    if (!filterMember) return null;
    const raw = meeting.availability[filterMember] ?? [];
    return new Set(raw.filter((d) => allowedDateSet.has(d.slice(0, 7) as YearMonth)));
  }, [filterMember, meeting.availability, allowedDateSet]);

  // 드롭다운 바깥 클릭 시 닫기
  useEffect(() => {
    if (!minFilterMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (minFilterMenuRef.current && !minFilterMenuRef.current.contains(e.target as Node)) {
        setMinFilterMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [minFilterMenuOpen]);

  const effectiveMinCount =
    minMemberFilter === 'all' ? respondedMembers.length : minMemberFilter;

  const allAvailableDates = useMemo(() => {
    if (respondedMembers.length === 0) return [];
    const list: string[] = [];
    for (const [dateStr, members] of dateToMembers.entries()) {
      if (minMemberFilter === 'all') {
        if (members.length === respondedMembers.length) {
          list.push(dateStr);
        }
      } else if (members.length >= minMemberFilter) {
        list.push(dateStr);
      }
    }
    return list.sort();
  }, [dateToMembers, respondedMembers.length, minMemberFilter]);

  const displayedRanges = useMemo(() => {
    if (filteredMemberDates) {
      return groupConsecutiveDates(Array.from(filteredMemberDates));
    }
    return groupConsecutiveDates(allAvailableDates);
  }, [filteredMemberDates, allAvailableDates]);

  const toggleDate = (dateStr: string) => {
    setSaveError(null);
    setSelectedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateStr)) {
        next.delete(dateStr);
      } else {
        next.add(dateStr);
      }
      return next;
    });
  };

  const handleComplete = async () => {
    try {
      setSaving(true);
      setSaveError(null);
      await onSaveAvailability(Array.from(selectedDates).sort());
      setFocusedDate(null);
      setMode('result');
    } catch {
      setSaveError('저장 중 문제가 발생했어요. 다시 시도해주세요.');
    } finally {
      setSaving(false);
    }
  };

  const focusedAvailable = focusedDate ? dateToMembers.get(focusedDate) ?? [] : [];
  const focusedUnavailable = focusedDate
    ? respondedMembers.filter((m) => !focusedAvailable.includes(m))
    : [];

  return (
    <div className="animate-screen-in flex min-h-[100svh] flex-col bg-[#FAFAF8]">
      {/* 상단 고정 헤더 */}
      <header className="sticky top-0 z-40 border-b border-[#ECE8E1] bg-[#FAFAF8]/95 backdrop-blur-sm">
        <div className="flex h-14 items-center justify-between px-3">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="만남 목록으로 돌아가기"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#191918] transition hover:bg-[#EEEBE5] active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="truncate text-[1.1rem] font-bold tracking-[-0.02em] text-[#191918]">
              {meeting.title}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {mode === 'select' && respondedMembers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFocusedDate(null);
                  setMode('result');
                }}
                className="cursor-pointer rounded-xl px-2.5 py-1.5 text-[0.82rem] font-semibold text-[#6B6963] transition hover:bg-[#EFECE6] hover:text-[#191918]"
              >
                현황
              </button>
            )}
            {user.isLeader && (
              <button
                type="button"
                onClick={onEditMeeting}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[0.82rem] font-semibold text-[#FF5A36] transition hover:bg-[#FFF0EC]"
              >
                <CalendarCog className="h-4 w-4" />
                달 설정
              </button>
            )}
          </div>
        </div>

        {/* 설정된 달이 2개 이상일 때 빠른 이동 탭 (선택 모드에서만 표시) */}
        {mode === 'select' && months.length > 1 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3">
            <button
              type="button"
              onClick={() => setActiveMonth('all')}
              className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-[0.84rem] font-semibold transition ${
                activeMonth === 'all'
                  ? 'bg-[#191918] text-white'
                  : 'bg-[#F0EDE7] text-[#6B6963] hover:text-[#191918]'
              }`}
            >
              전체
            </button>
            {months.map((ym) => (
              <button
                key={ym}
                type="button"
                onClick={() => setActiveMonth(ym)}
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-[0.84rem] font-semibold transition ${
                  activeMonth === ym
                    ? 'bg-[#FF5A36] text-white'
                    : 'bg-[#F0EDE7] text-[#6B6963] hover:text-[#191918]'
                }`}
              >
                {formatShortMonthLabel(ym)}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex flex-1 flex-col gap-4 p-4 pb-[max(6.25rem,env(safe-area-inset-bottom))]">
        {/* 선택 모드 안내 문구 */}
        {mode === 'select' && (
          <div className="px-1">
            <p className="text-[0.95rem] font-medium text-[#191918]">
              <strong className="font-extrabold underline decoration-2 underline-offset-4">
                가능한 날짜
              </strong>
              를 클릭하거나 길게 눌러 선택해 주세요.
            </p>
          </div>
        )}

        {/* 대표자가 설정한 달의 캘린더 */}
        {months.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-[#DDD8CF] bg-white px-6 py-16 text-center">
            <p className="text-[1rem] font-semibold text-[#191918]">
              아직 설정된 달이 없어요
            </p>
            {user.isLeader && (
              <button
                type="button"
                onClick={onEditMeeting}
                className="mt-4 cursor-pointer rounded-xl bg-[#FF5A36] px-4 py-2.5 text-[0.9rem] font-semibold text-white"
              >
                달 설정하기
              </button>
            )}
          </div>
        ) : mode === 'result' ? (
          <section className="overflow-hidden rounded-[24px] border border-[#E7E3DC] bg-white py-5 shadow-[0_2px_10px_rgba(25,25,24,0.03)]">
            {/* 고정 상단: < 2027년 1월 > + 확정 배지 */}
            {(() => {
              const activeYm = months[resultMonthIdx] ?? months[0];
              const activeCells = getMonthCalendarCells(activeYm);
              const hasConfirmedInActive = confirmed
                ? activeCells.some(
                    (c) =>
                      c.dateStr !== null &&
                      c.dateStr >= confirmed.startDate &&
                      c.dateStr <= confirmed.endDate
                  )
                : false;
              return (
                <div className="flex items-center justify-between gap-2 px-5 pb-4">
                  <div className="flex items-center gap-0.5">
                    {months.length > 1 && (
                      <button
                        type="button"
                        disabled={resultMonthIdx === 0}
                        onClick={() => scrollToResultMonth(resultMonthIdx - 1)}
                        aria-label="이전 달 보기"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#191918] transition hover:bg-[#F3F0EA] active:scale-90 disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <ChevronLeft className="h-4.5 w-4.5" />
                      </button>
                    )}
                    <h3 className="text-[1.2rem] font-extrabold tracking-[-0.02em] text-[#191918]">
                      {formatMonthLabel(activeYm)}
                    </h3>
                    {months.length > 1 && (
                      <button
                        type="button"
                        disabled={resultMonthIdx === months.length - 1}
                        onClick={() => scrollToResultMonth(resultMonthIdx + 1)}
                        aria-label="다음 달 보기"
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#191918] transition hover:bg-[#F3F0EA] active:scale-90 disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <ChevronRight className="h-4.5 w-4.5" />
                      </button>
                    )}
                  </div>
                  {confirmed && hasConfirmedInActive && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-[0.74rem] font-bold text-[#166534]">
                      <CalendarCheck2 className="h-3 w-3" />
                      {formatConfirmedLabel(confirmed.startDate, confirmed.endDate)}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* 고정 요일 헤더 */}
            <div className="grid grid-cols-7 px-3.5 pb-2 text-center">
              {WEEKDAYS_KO.map((label, idx) => (
                <div
                  key={label}
                  className={`text-[0.78rem] font-semibold ${
                    idx === 0
                      ? 'text-[#E5484D]'
                      : idx === 6
                        ? 'text-[#2F6FE4]'
                        : 'text-[#8A867E]'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            {/* 박스 안에서 좌우로 움직이는 날짜 그리드 */}
            <div
              onPointerDown={handleCarouselPointerDown}
              onPointerMove={handleCarouselPointerMove}
              onPointerUp={handleCarouselPointerEnd}
              onPointerCancel={handleCarouselPointerEnd}
              onClickCapture={(e) => {
                if (suppressCarouselClickRef.current) {
                  e.stopPropagation();
                  e.preventDefault();
                  suppressCarouselClickRef.current = false;
                }
              }}
              className={months.length > 1 ? 'touch-pan-y select-none overflow-hidden' : ''}
            >
              <div
                style={
                  months.length > 1
                    ? {
                        transform: `translate3d(calc(-${resultMonthIdx * 100}% + ${carouselDragX}px), 0, 0)`,
                        transition: isDraggingCarousel
                          ? 'none'
                          : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }
                    : undefined
                }
                className={months.length > 1 ? 'flex will-change-transform' : ''}
              >
                {months.map((ym) => {
                  const cells = getMonthCalendarCells(ym);
                  return (
                    <div
                      key={ym}
                      className={`grid grid-cols-7 gap-y-1.5 px-3.5 text-center ${
                        months.length > 1 ? 'w-full shrink-0' : ''
                      }`}
                    >
                      {cells.map((cell) => {
                        if (cell.day === null || cell.dateStr === null) {
                          return <div key={cell.key} className="h-12" />;
                        }
                        const dateStr = cell.dateStr;
                        const defaultTextColor =
                          cell.dayOfWeek === 0
                            ? 'text-[#E5484D]'
                            : cell.dayOfWeek === 6
                              ? 'text-[#2F6FE4]'
                              : 'text-[#191918]';
                        const isFocused = focusedDate === dateStr;

                        if (filteredMemberDates) {
                          const pickedByFriend = filteredMemberDates.has(dateStr);
                          return (
                            <div key={cell.key} className="flex h-12 items-center justify-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setFocusedDate((prev) => (prev === dateStr ? null : dateStr))
                                }
                                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[0.94rem] font-semibold tabular-nums transition active:scale-90 ${
                                  pickedByFriend
                                    ? 'bg-[#FF5A36] font-bold text-white shadow-[0_2px_8px_rgba(255,90,54,0.28)]'
                                    : `${defaultTextColor} opacity-45 hover:opacity-80`
                                } ${isFocused ? 'ring-2 ring-[#191918]' : ''}`}
                              >
                                {cell.day}
                              </button>
                            </div>
                          );
                        }

                        const availableMembers = dateToMembers.get(dateStr) ?? [];
                        const count = availableMembers.length;
                        const isAllAvailable =
                          respondedMembers.length > 0 &&
                          (minMemberFilter === 'all'
                            ? count === effectiveMinCount
                            : count >= effectiveMinCount);
                        const isConfirmed =
                          confirmed !== null &&
                          dateStr >= confirmed.startDate &&
                          dateStr <= confirmed.endDate;
                        const isConfirmedStart =
                          isConfirmed && confirmed !== null && dateStr === confirmed.startDate;
                        const isConfirmedEnd =
                          isConfirmed && confirmed !== null && dateStr === confirmed.endDate;
                        const isBandLeftCap =
                          isConfirmedStart || cell.dayOfWeek === 0 || cell.day === 1;
                        const isBandRightCap = isConfirmedEnd || cell.dayOfWeek === 6;

                        return (
                          <div
                            key={cell.key}
                            className="relative flex h-12 items-center justify-center"
                          >
                            {isConfirmed && (
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 bg-[#BBF7D0]/90 ${
                                  isBandLeftCap
                                    ? 'left-0.5 rounded-l-full border-l-2 border-[#16A34A]'
                                    : ''
                                } ${
                                  isBandRightCap
                                    ? 'right-0.5 rounded-r-full border-r-2 border-[#16A34A]'
                                    : ''
                                } border-y-2 border-[#16A34A]`}
                              />
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setFocusedDate((prev) => (prev === dateStr ? null : dateStr))
                              }
                              className={`relative z-10 flex h-10 w-10 cursor-pointer flex-col items-center justify-center rounded-2xl text-[0.92rem] leading-none font-semibold tabular-nums transition active:scale-90 ${
                                isConfirmed
                                  ? 'font-extrabold text-[#14532D]'
                                  : isAllAvailable
                                    ? 'bg-[#DCFCE7] font-bold text-[#166534]'
                                    : count > 0
                                      ? 'bg-[#F3F0EA] text-[#191918]'
                                      : `${defaultTextColor} hover:bg-[#F8F6F2]`
                              } ${isFocused ? 'ring-2 ring-[#191918]' : ''}`}
                            >
                              <span>{cell.day}</span>
                              {count > 0 && !isConfirmed && (
                                <span
                                  className={`mt-0.5 text-[0.62rem] font-bold leading-none ${
                                    isAllAvailable ? 'text-[#15803D]' : 'text-[#7A756C]'
                                  }`}
                                >
                                  {count}명
                                </span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        ) : (
          <div className="flex flex-col gap-4">
          {visibleMonths.map((ym) => {
            const cells = getMonthCalendarCells(ym);
            return (
              <section
                key={ym}
                className="rounded-[24px] border border-[#E7E3DC] bg-white px-3.5 py-5 shadow-[0_2px_10px_rgba(25,25,24,0.03)]"
              >
                <div className="flex items-center justify-between gap-2 px-1.5 pb-4">
                  <h3 className="text-[1.2rem] font-extrabold tracking-[-0.02em] text-[#191918]">
                    {formatMonthLabel(ym)}
                  </h3>
                </div>

                {/* 요일 헤더 */}
                <div className="grid grid-cols-7 pb-2 text-center">
                  {WEEKDAYS_KO.map((label, idx) => (
                    <div
                      key={label}
                      className={`text-[0.78rem] font-semibold ${
                        idx === 0
                          ? 'text-[#E5484D]'
                          : idx === 6
                            ? 'text-[#2F6FE4]'
                            : 'text-[#8A867E]'
                      }`}
                    >
                      {label}
                    </div>
                  ))}
                </div>

                {/* 날짜 그리드 */}
                <div className="grid grid-cols-7 gap-y-1.5 text-center">
                  {cells.map((cell) => {
                    if (cell.day === null || cell.dateStr === null) {
                      return <div key={cell.key} className="h-12" />;
                    }
                    const dateStr = cell.dateStr;
                    const isToday = dateStr === todayStr;
                    const defaultTextColor =
                      cell.dayOfWeek === 0
                        ? 'text-[#E5484D]'
                        : cell.dayOfWeek === 6
                          ? 'text-[#2F6FE4]'
                          : 'text-[#191918]';
                    const isSelected = selectedDates.has(dateStr);
                    const prevDateStr = addDaysToDateStr(dateStr, -1);
                    const nextDateStr = addDaysToDateStr(dateStr, 1);
                    const connectLeft =
                      isSelected &&
                      cell.dayOfWeek > 0 &&
                      cell.day > 1 &&
                      selectedDates.has(prevDateStr);
                    const daysInThisMonth = new Date(
                      Number(ym.split('-')[0]),
                      Number(ym.split('-')[1]),
                      0
                    ).getDate();
                    const connectRight =
                      isSelected &&
                      cell.dayOfWeek < 6 &&
                      cell.day < daysInThisMonth &&
                      selectedDates.has(nextDateStr);

                    return (
                      <div key={cell.key} className="relative flex h-12 items-center justify-center">
                        {isSelected && (
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute top-1/2 h-10 -translate-y-1/2 bg-[#16A34A] shadow-[0_2px_8px_rgba(22,163,74,0.22)] ${
                              connectLeft ? 'left-0' : 'left-1 rounded-l-full'
                            } ${connectRight ? 'right-0' : 'right-1 rounded-r-full'}`}
                          />
                        )}
                        <button
                          type="button"
                          data-select-date={dateStr}
                          onPointerDown={(e) => handleDatePointerDown(dateStr, e)}
                          onContextMenu={(e) => e.preventDefault()}
                          onClick={() => {
                            if (suppressNextClickRef.current) {
                              suppressNextClickRef.current = false;
                              return;
                            }
                            toggleDate(dateStr);
                          }}
                          className={`relative z-10 flex h-10 w-full cursor-pointer select-none items-center justify-center rounded-full text-[0.94rem] font-semibold tabular-nums transition active:scale-95 ${
                            isSelected
                              ? 'font-bold text-white'
                              : isToday
                                ? 'mx-auto w-10 bg-[#FFF0EC] font-bold text-[#FF5A36] ring-1.5 ring-[#FF5A36]/50'
                                : `mx-auto w-10 ${defaultTextColor} hover:bg-[#F3F0EA]`
                          }`}
                        >
                          {cell.day}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          </div>
        )}

        {/* 결과 보기 가로 스와이프 페이지 인디케이터 */}
        {mode === 'result' && months.length > 1 && (
          <div className="-mt-1.5 flex items-center justify-center gap-1.5" aria-label="달 페이지 표시">
            {months.map((ym, idx) => (
              <button
                key={ym}
                type="button"
                aria-label={`${formatShortMonthLabel(ym)} 보기`}
                onClick={() => scrollToResultMonth(idx)}
                className={`h-1.5 cursor-pointer rounded-full transition-all ${
                  resultMonthIdx === idx ? 'w-5 bg-[#FF5A36]' : 'w-1.5 bg-[#D8D3CA]'
                }`}
              />
            ))}
          </div>
        )}

        {/* 결과 보기: 모두 / N명 이상 가능한 날 요약 (이름 필터 선택 시 숨김) */}
        {mode === 'result' && !filterMember && (
          <section className="rounded-[22px] border border-[#E7E3DC] bg-white p-4 shadow-[0_2px_10px_rgba(25,25,24,0.03)]">
            <div className="flex items-center justify-between">
              <div ref={minFilterMenuRef} className="relative">
                {minFilterOptions.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setMinFilterMenuOpen((prev) => !prev)}
                    aria-haspopup="listbox"
                    aria-expanded={minFilterMenuOpen}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1 py-0.5 text-[0.95rem] font-bold text-[#191918] transition hover:bg-[#F3F0EA] active:scale-[0.98]"
                  >
                    <span>
                      {minMemberFilter === 'all'
                        ? '모두 가능한 날'
                        : `${minMemberFilter}명 이상 가능한 날`}
                    </span>
                    <ChevronDown
                      className={`h-4.5 w-4.5 text-[#6B6963] transition-transform ${
                        minFilterMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                ) : (
                  <h4 className="px-1 py-0.5 text-[0.95rem] font-bold text-[#191918]">
                    모두 가능한 날
                  </h4>
                )}

                {minFilterMenuOpen && minFilterOptions.length > 1 && (
                  <div
                    role="listbox"
                    aria-label="가능 인원 필터"
                    className="animate-screen-in absolute top-full left-0 z-30 mt-1.5 min-w-[120px] overflow-hidden rounded-2xl border border-[#E7E3DC] bg-white py-1 shadow-[0_10px_28px_rgba(25,25,24,0.14)]"
                  >
                    {minFilterOptions.map((opt) => {
                      const selected = minMemberFilter === opt.value;
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setMinMemberFilter(opt.value);
                            setMinFilterMenuOpen(false);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between px-3.5 py-2 text-left text-[0.88rem] font-semibold transition ${
                            selected
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'text-[#191918] hover:bg-[#F5F3EE]'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {selected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {minMemberFilter === 'all' && respondedMembers.length === 1 && (
                <span className="text-[0.74rem] text-[#8A867E]">
                  현재 1명 참여 기준
                </span>
              )}
            </div>

            {displayedRanges.length === 0 ? (
              <p className="mt-2.5 text-[0.88rem] text-[#8A867E]">
                {minMemberFilter === 'all'
                  ? '아직 모두 가능한 날이 없어요. 날짜를 눌러 누가 가능한지 확인해보세요.'
                  : `${minMemberFilter}명 이상 가능한 날이 아직 없어요.`}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {displayedRanges.map((range) => (
                  <span
                    key={`${range.start}-${range.end}`}
                    className="rounded-full bg-[#DCFCE7] px-3 py-1.5 text-[0.84rem] font-semibold text-[#166534]"
                  >
                    {formatDateRangeKo(range)}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 결과 보기: 참여 현황 카드 (가장 아래) */}
        {mode === 'result' && (
          <section className="rounded-[22px] border border-[#E7E3DC] bg-white p-4 shadow-[0_2px_10px_rgba(25,25,24,0.03)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[0.95rem] font-bold text-[#191918]">
                참여 현황{' '}
                <span className="text-[#FF5A36] tabular-nums">
                  {respondedMembers.length}/{meetingMembers.length}
                </span>
              </h3>
              <div className="flex items-center gap-1.5">
                {user.isLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDefaultDate(null);
                      setConfirmModalOpen(true);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[0.74rem] font-bold transition active:scale-95 ${
                      confirmed
                        ? 'bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0]'
                        : 'bg-[#191918] text-white hover:bg-[#2c2c2a]'
                    }`}
                  >
                    <CalendarCheck2 className="h-3 w-3" />
                    {confirmed ? '확정 수정' : '일정 확정'}
                  </button>
                )}
                {filterMember ? (
                  <button
                    type="button"
                    onClick={() => setFilterMember(null)}
                    className="cursor-pointer rounded-full bg-[#F3F0EA] px-2.5 py-0.5 text-[0.74rem] font-semibold text-[#6B6963] transition hover:bg-[#E7E3DC] hover:text-[#191918]"
                  >
                    전체 보기
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[0.76rem] font-medium text-[#166534]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#DCFCE7] ring-1 ring-[#86EFAC]" />
                    {minMemberFilter === 'all' ? '모두 가능' : `${minMemberFilter}명 이상`}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {respondedMembers.map((name) => {
                const isSelectedFilter = filterMember === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() =>
                      setFilterMember((prev) => (prev === name ? null : name))
                    }
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[0.78rem] font-semibold transition active:scale-95 ${
                      isSelectedFilter
                        ? 'bg-[#FF5A36] text-white shadow-[0_2px_8px_rgba(255,90,54,0.28)]'
                        : filterMember
                          ? 'bg-[#F3F0EA] text-[#6B6963] hover:bg-[#E7E3DC]'
                          : 'bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0]'
                    }`}
                  >
                    <Check className="h-3 w-3 stroke-[2.5]" />
                    {name}
                  </button>
                );
              })}
              {pendingMembers.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center rounded-full bg-[#F3F0EA] px-2.5 py-1 text-[0.78rem] font-medium text-[#9A968E]"
                >
                  {name}
                </span>
              ))}
            </div>
          </section>
        )}

        {saveError && (
          <p role="alert" className="px-1 text-center text-[0.88rem] font-medium text-[#E5484D]">
            {saveError}
          </p>
        )}
      </main>

      {/* 제일 하단 고정 액션 버튼 */}
      {months.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] bg-gradient-to-t from-[#FAFAF8] via-[#FAFAF8]/95 to-transparent px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {mode === 'select' ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleComplete}
              className="pointer-events-auto h-14 w-full cursor-pointer rounded-2xl bg-[#191918] text-[1.02rem] font-semibold text-white shadow-[0_8px_24px_rgba(25,25,24,0.18)] transition hover:bg-[#2c2c2a] active:scale-[0.98] disabled:opacity-60"
            >
              {saving
                ? '저장 중...'
                : selectedDates.size > 0
                  ? `완료 (${selectedDates.size}일 선택)`
                  : '완료'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                closeDateSheet();
                setMode('select');
              }}
              className="pointer-events-auto flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#191918] bg-white text-[1rem] font-semibold text-[#191918] shadow-[0_4px_16px_rgba(25,25,24,0.08)] transition hover:bg-[#F5F3EE] active:scale-[0.98]"
            >
              <Pencil className="h-4.5 w-4.5" />
              내 날짜 수정하기
            </button>
          )}
        </div>
      )}

      {/* 결과 보기: 날짜 상세 바텀시트 (Portal로 현재 화면 뷰포트 하단에 고정, 드래그로 닫기 지원) */}
      {mode === 'result' &&
        focusedDate &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[1px]"
            onClick={closeDateSheet}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${formatFullDateKo(focusedDate)} 참여 상세`}
              style={{
                transform: sheetEntered ? `translateY(${sheetDragY}px)` : 'translateY(100%)',
                transition: isDraggingSheet ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="w-full max-w-[430px] rounded-t-[28px] bg-white px-5 pt-2.5 pb-[max(1.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_36px_rgba(25,25,24,0.14)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 드래그 핸들 & 헤더 영역 */}
              <div
                onPointerDown={handleSheetPointerDown}
                onPointerMove={handleSheetPointerMove}
                onPointerUp={handleSheetPointerUp}
                onPointerCancel={handleSheetPointerUp}
                className="touch-none select-none pb-3"
              >
                <div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-[#DDD8CF]" />
                <div className="flex items-center justify-between">
                  <h4 className="text-[1.15rem] font-extrabold tracking-[-0.02em] text-[#191918]">
                    {formatFullDateKo(focusedDate)}
                  </h4>
                  <button
                    type="button"
                    onClick={closeDateSheet}
                    onPointerDown={(e) => e.stopPropagation()}
                    aria-label="닫기"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#6B6963] transition hover:bg-[#F2EFEA]"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-4 pt-1 text-[0.92rem]">
                <div>
                  <div className="flex items-center gap-1.5 pb-2">
                    <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                    <span className="font-bold text-[#166534]">
                      가능 ({focusedAvailable.length}명)
                    </span>
                  </div>
                  {focusedAvailable.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {focusedAvailable.map((name) => (
                        <span
                          key={name}
                          className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[0.84rem] font-semibold text-[#166534]"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[0.88rem] text-[#8A867E]">가능한 사람이 없어요.</p>
                  )}
                </div>

                {focusedUnavailable.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 pb-2">
                      <span className="h-2 w-2 rounded-full bg-[#C9C4BA]" />
                      <span className="font-bold text-[#6B6963]">
                        불가능 / 미선택 ({focusedUnavailable.length}명)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {focusedUnavailable.map((name) => (
                        <span
                          key={name}
                          className="rounded-full bg-[#F3F0EA] px-3 py-1 text-[0.84rem] font-medium text-[#6B6963]"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {user.isLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetDate = focusedDate;
                      closeDateSheet();
                      setConfirmDefaultDate(targetDate);
                      setConfirmModalOpen(true);
                    }}
                    className="flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#86EFAC] bg-[#DCFCE7] text-[0.9rem] font-bold text-[#166534] transition hover:bg-[#BBF7D0] active:scale-[0.98]"
                  >
                    <CalendarCheck2 className="h-4 w-4" />
                    {confirmed ? '이 날짜로 확정 변경' : '이 날짜로 일정 확정'}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 대표자 전용 일정 확정/수정 모달 */}
      <ConfirmScheduleModal
        isOpen={confirmModalOpen}
        initialSchedule={confirmed}
        defaultDate={confirmDefaultDate}
        onClose={() => setConfirmModalOpen(false)}
        onSave={onSaveConfirmedSchedule}
      />
    </div>
  );
}
