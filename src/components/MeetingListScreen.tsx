import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarCheck2,
  ChevronRight,
  Clock,
  HelpCircle,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Plus,
  Send,
  Settings,
  X,
} from 'lucide-react';
import { ConfirmScheduleModal } from './ConfirmScheduleModal';
import { useHistoryBackClose } from '../hooks/useHistoryBackClose';
import type { FeedbackItem } from '../services/feedbackRepository';
import type { NoticeContent } from '../services/noticeRepository';
import type { ConfirmedSchedule, Meeting, UserSession } from '../types/meeting';
import { formatConfirmedLabel } from '../utils/dateUtils';

interface MeetingListScreenProps {
  user: UserSession;
  meetings: Meeting[];
  notice: NoticeContent;
  feedbacks: FeedbackItem[];
  loading: boolean;
  onSelectMeeting: (meeting: Meeting) => void;
  onCreateMeeting: () => void;
  onEditMeeting: (meeting: Meeting) => void;
  onSaveConfirmedSchedule: (meetingId: string, schedule: ConfirmedSchedule | null) => Promise<void>;
  onSaveNotice: (content: NoticeContent) => Promise<void>;
  onSubmitFeedback: (message: string) => Promise<void>;
  onDeleteFeedback: (feedbackId: string) => Promise<void>;
  onOpenSettings: () => void;
  onLogout: () => void;
}

function formatFeedbackTime(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${mins}`;
}

const FEEDBACK_SEEN_AT_KEY = 'vico_when_we_meet_feedback_seen_at_v1';

function readFeedbackSeenAt(): number {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_SEEN_AT_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeFeedbackSeenAt(ts: number): void {
  try {
    window.localStorage.setItem(FEEDBACK_SEEN_AT_KEY, String(ts));
  } catch {
    // ignore storage errors
  }
}

export function MeetingListScreen({
  user,
  meetings,
  notice,
  feedbacks,
  loading,
  onSelectMeeting,
  onCreateMeeting,
  onEditMeeting,
  onSaveConfirmedSchedule,
  onSaveNotice,
  onSubmitFeedback,
  onDeleteFeedback,
  onOpenSettings,
  onLogout,
}: MeetingListScreenProps) {
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [confirmedDetailId, setConfirmedDetailId] = useState<string | null>(null);
  const [confirmEditMeetingId, setConfirmEditMeetingId] = useState<string | null>(null);

  const closeNoticeWithHistory = useHistoryBackClose(
    noticeOpen,
    'noticePopupOpen',
    () => setNoticeOpen(false)
  );
  const closeConfirmedDetailWithHistory = useHistoryBackClose(
    confirmedDetailId !== null,
    'confirmedDetailOpen',
    () => setConfirmedDetailId(null)
  );

  const confirmedDetailMeeting = confirmedDetailId
    ? meetings.find((m) => m.id === confirmedDetailId) ?? null
    : null;
  const confirmEditMeeting = confirmEditMeetingId
    ? meetings.find((m) => m.id === confirmEditMeetingId) ?? null
    : null;
  const [noticeTitleDraft, setNoticeTitleDraft] = useState('');
  const [noticeDraft, setNoticeDraft] = useState('');
  const [savingNotice, setSavingNotice] = useState(false);
  const [noticeError, setNoticeError] = useState<string | null>(null);

  const [feedbackFormOpen, setFeedbackFormOpen] = useState(false);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackSeenAt, setFeedbackSeenAt] = useState<number>(() => readFeedbackSeenAt());

  const unreadFeedbackCount = user.isLeader
    ? feedbacks.filter((item) => item.createdAt > feedbackSeenAt).length
    : 0;

  const markFeedbacksSeen = () => {
    const latestCreatedAt = feedbacks.reduce((max, item) => Math.max(max, item.createdAt), 0);
    const seenAt = Math.max(Date.now(), latestCreatedAt);
    setFeedbackSeenAt(seenAt);
    writeFeedbackSeenAt(seenAt);
  };

  const openNotice = () => {
    setNoticeTitleDraft(notice.title);
    setNoticeDraft(notice.text);
    setNoticeError(null);
    setFeedbackFormOpen(false);
    setFeedbackDraft('');
    setFeedbackError(null);
    setFeedbackSent(false);
    if (user.isLeader) {
      markFeedbacksSeen();
    }
    setNoticeOpen(true);
  };

  const handleSaveNotice = async () => {
    try {
      setSavingNotice(true);
      setNoticeError(null);
      await onSaveNotice({ title: noticeTitleDraft, text: noticeDraft });
      closeNoticeWithHistory();
    } catch {
      setNoticeError('저장 중 문제가 발생했어요. 다시 시도해주세요.');
    } finally {
      setSavingNotice(false);
    }
  };

  const handleSendFeedback = async () => {
    const trimmed = feedbackDraft.trim();
    if (!trimmed) {
      setFeedbackError('보낼 의견을 입력해주세요.');
      return;
    }
    try {
      setSendingFeedback(true);
      setFeedbackError(null);
      await onSubmitFeedback(trimmed);
      setFeedbackDraft('');
      setFeedbackFormOpen(false);
      setFeedbackSent(true);
    } catch {
      setFeedbackError('전송 중 문제가 발생했어요. 다시 시도해주세요.');
    } finally {
      setSendingFeedback(false);
    }
  };

  return (
    <div className="animate-screen-in flex min-h-[100svh] flex-col bg-[#FAFAF8]">
      {/* 상단 고정 헤더 */}
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-[#ECE8E1] bg-[#FAFAF8]/95 px-4 backdrop-blur-sm">
        <div className="flex items-center gap-1.5">
          <span className="text-[1.05rem] font-bold tracking-[-0.02em] text-[#191918]">
            {user.name}
          </span>
          {user.isLeader && (
            <span className="rounded-full bg-[#FFF0EC] px-2 py-0.5 text-[0.72rem] font-bold text-[#FF5A36]">
              대표자
            </span>
          )}
          <button
            type="button"
            onClick={openNotice}
            aria-label="안내 멘트 보기"
            className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8A867E] transition hover:bg-[#EFECE6] hover:text-[#191918] active:scale-95"
          >
            <HelpCircle className="h-4.5 w-4.5" />
            {user.isLeader && unreadFeedbackCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF5A36] px-1 text-[0.62rem] font-bold text-white">
                {unreadFeedbackCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-1">
          {user.isLeader && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[0.82rem] font-semibold text-[#191918] transition hover:bg-[#EFECE6]"
            >
              <Settings className="h-3.5 w-3.5" />
              설정
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[0.82rem] font-medium text-[#6B6963] transition hover:bg-[#EFECE6] hover:text-[#191918]"
          >
            <LogOut className="h-3.5 w-3.5" />
            나가기
          </button>
        </div>
      </header>

      {/* 만남 칸 목록 (한 칸당 세로 화면의 약 1/3 크기) */}
      <main className="flex flex-1 flex-col gap-3.5 p-4 pb-[max(6rem,env(safe-area-inset-bottom))]">
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-[0.95rem] text-[#8A867E]">
            불러오는 중...
          </div>
        ) : meetings.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border border-dashed border-[#DDD8CF] bg-white/70 px-6 py-16 text-center">
            <p className="text-[1.05rem] font-semibold text-[#191918]">
              아직 등록된 만남이 없어요
            </p>
            <p className="mt-1.5 text-[0.9rem] text-[#6B6963]">
              {user.isLeader
                ? '아래 버튼을 눌러 첫 만남과 캘린더 달을 설정해보세요.'
                : '대표자가 만남을 설정하면 여기에 표시돼요.'}
            </p>
          </div>
        ) : (
          meetings.map((meeting) => {
            const hasResponded = Object.prototype.hasOwnProperty.call(
              meeting.availability,
              user.name
            );
            const confirmed = meeting.confirmedSchedule ?? null;
            return (
              <div
                key={meeting.id}
                className="group relative h-[30svh] min-h-[180px] max-h-[260px] w-full"
              >
                <button
                  type="button"
                  onClick={() => onSelectMeeting(meeting)}
                  className={`flex h-full w-full cursor-pointer flex-col items-center justify-center rounded-[26px] border bg-white px-6 text-center shadow-[0_2px_10px_rgba(25,25,24,0.04)] transition active:scale-[0.985] hover:shadow-[0_6px_20px_rgba(25,25,24,0.07)] ${
                    hasResponded
                      ? 'border-[#86EFAC] hover:border-[#4ADE80]'
                      : 'border-[#FCA5A5] hover:border-[#F87171]'
                  }`}
                >
                  <span className="line-clamp-2 text-[1.65rem] leading-[1.28] font-extrabold tracking-[-0.025em] text-[#191918]">
                    {meeting.title}
                  </span>
                  <span
                    className={`mt-3 inline-flex items-center gap-0.5 text-[0.88rem] font-semibold transition ${
                      hasResponded
                        ? 'text-[#166534] group-hover:text-[#15803D]'
                        : 'text-[#E5484D] group-hover:text-[#C82E33]'
                    }`}
                  >
                    {hasResponded ? '캘린더 보기' : '날짜 선택하기'}
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>

                {confirmed && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmedDetailId(meeting.id);
                    }}
                    className="absolute bottom-3.5 left-1/2 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full border border-[#86EFAC] bg-[#DCFCE7] py-1.5 pr-2.5 pl-3.5 text-[0.8rem] font-bold whitespace-nowrap text-[#166534] shadow-[0_2px_8px_rgba(22,163,74,0.14)] transition hover:bg-[#BBF7D0] active:scale-95"
                  >
                    <span>{formatConfirmedLabel(confirmed.startDate, confirmed.endDate)}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  </button>
                )}

              {user.isLeader && (
                <div className="absolute top-3.5 right-3.5 flex items-center">
                  <button
                    type="button"
                    onClick={() => onEditMeeting(meeting)}
                    aria-label={`${meeting.title} 설정`}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F1EB] text-[#6B6963] transition hover:bg-[#191918] hover:text-white active:scale-95"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              )}
              </div>
            );
          })
        )}
      </main>

      {/* 대표자 전용 만남 추가 버튼 */}
      {user.isLeader && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 mx-auto max-w-[430px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onCreateMeeting}
            className="pointer-events-auto flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#191918] text-[1rem] font-semibold text-white shadow-[0_8px_24px_rgba(25,25,24,0.2)] transition hover:bg-[#2c2c2a] active:scale-[0.98]"
          >
            <Plus className="h-5 w-5" />
            만남 추가
          </button>
        </div>
      )}

      {/* 물음표(?) 멘트 팝업 (7명 전체 조회, 대표자만 작성/수정) */}
      {noticeOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-6 backdrop-blur-[1px]"
            onClick={closeNoticeWithHistory}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="안내 멘트"
              className="animate-screen-in w-full max-w-[340px] rounded-[24px] bg-white p-5 shadow-[0_12px_36px_rgba(25,25,24,0.18)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 pb-2.5">
                {user.isLeader ? (
                  <input
                    type="text"
                    maxLength={40}
                    value={noticeTitleDraft}
                    onChange={(e) => setNoticeTitleDraft(e.target.value)}
                    placeholder="제목을 입력하세요"
                    aria-label="안내 제목"
                    className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-[1.02rem] font-bold tracking-[-0.02em] text-[#191918] outline-none transition placeholder:font-semibold placeholder:text-[#B5B0A8] hover:border-[#E2DED6] focus:border-[#FF5A36] focus:bg-[#FAFAF8]"
                  />
                ) : (
                  <h3 className="min-w-0 flex-1 truncate text-[1.02rem] font-bold tracking-[-0.02em] text-[#191918]">
                    {notice.title.trim()}
                  </h3>
                )}
                <button
                  type="button"
                  onClick={closeNoticeWithHistory}
                  aria-label="닫기"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A867E] transition hover:bg-[#F2EFEA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {user.isLeader ? (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    maxLength={120}
                    value={noticeDraft}
                    onChange={(e) => setNoticeDraft(e.target.value)}
                    placeholder="친구들에게 남길 짧은 멘트를 입력하세요"
                    className="w-full resize-none rounded-xl border border-[#E2DED6] bg-[#FAFAF8] p-3 text-[0.9rem] leading-relaxed text-[#191918] outline-none transition placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:bg-white"
                  />
                  {noticeError && (
                    <p role="alert" className="text-[0.8rem] font-medium text-[#E5484D]">
                      {noticeError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={savingNotice}
                    onClick={handleSaveNotice}
                    className="h-11 w-full cursor-pointer rounded-xl bg-[#191918] text-[0.92rem] font-semibold text-white transition hover:bg-[#2c2c2a] active:scale-[0.98] disabled:opacity-60"
                  >
                    {savingNotice ? '저장 중...' : '저장'}
                  </button>

                  {/* 참여자들이 보낸 의견 목록 */}
                  <div className="border-t border-[#EFECE6] pt-3">
                    <div className="flex items-center justify-between pb-2">
                      <span className="text-[0.8rem] font-bold text-[#191918]">
                        받은 의견{' '}
                        <span className="text-[#FF5A36] tabular-nums">{feedbacks.length}</span>
                      </span>
                    </div>
                    {feedbacks.length === 0 ? (
                      <p className="rounded-xl bg-[#FAFAF8] py-3 text-center text-[0.8rem] text-[#9A968E]">
                        아직 도착한 의견이 없어요.
                      </p>
                    ) : (
                      <div className="max-h-44 space-y-2 overflow-y-auto pr-0.5">
                        {feedbacks.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-[#ECE8E1] bg-[#FAFAF8] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[0.78rem] font-bold text-[#191918]">
                                  {item.author}
                                </span>
                                <span className="text-[0.7rem] text-[#9A968E] tabular-nums">
                                  {formatFeedbackTime(item.createdAt)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteFeedback(item.id)}
                                aria-label="의견 삭제"
                                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#9A968E] transition hover:bg-[#FDECEC] hover:text-[#E5484D]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-[0.83rem] leading-snug text-[#4A4843]">
                              {item.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <p className="whitespace-pre-wrap text-[0.9rem] leading-relaxed text-[#4A4843]">
                    {notice.text.trim() ? notice.text : '아직 남겨진 멘트가 없어요.'}
                  </p>

                  {feedbackSent && (
                    <p className="rounded-xl bg-[#DCFCE7] px-3 py-2 text-center text-[0.82rem] font-semibold text-[#166534]">
                      의견을 보냈어요!
                    </p>
                  )}

                  {feedbackFormOpen ? (
                    <div className="space-y-2 border-t border-[#EFECE6] pt-3">
                      <textarea
                        rows={3}
                        maxLength={200}
                        value={feedbackDraft}
                        onChange={(e) => {
                          setFeedbackError(null);
                          setFeedbackDraft(e.target.value);
                        }}
                        placeholder="의견이나 건의사항을 적어주세요"
                        className="w-full resize-none rounded-xl border border-[#E2DED6] bg-[#FAFAF8] p-3 text-[0.88rem] leading-relaxed text-[#191918] outline-none transition placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:bg-white"
                      />
                      {feedbackError && (
                        <p role="alert" className="text-[0.8rem] font-medium text-[#E5484D]">
                          {feedbackError}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFeedbackFormOpen(false);
                            setFeedbackError(null);
                          }}
                          className="h-10 flex-1 cursor-pointer rounded-xl bg-[#F3F0EA] text-[0.86rem] font-semibold text-[#6B6963] transition hover:bg-[#E7E3DC]"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          disabled={sendingFeedback}
                          onClick={handleSendFeedback}
                          className="inline-flex h-10 flex-[2] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#191918] text-[0.88rem] font-semibold text-white transition hover:bg-[#2c2c2a] active:scale-[0.98] disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {sendingFeedback ? '보내는 중...' : '보내기'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setFeedbackSent(false);
                        setFeedbackFormOpen(true);
                      }}
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#191918] text-[0.9rem] font-semibold text-white transition hover:bg-[#2c2c2a] active:scale-[0.98]"
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                      의견 남기기
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* 확정 일정 상세 팝업 (어디서 몇 시에 모일지) */}
      {confirmedDetailMeeting &&
        confirmedDetailMeeting.confirmedSchedule &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-6 backdrop-blur-[1px]"
            onClick={closeConfirmedDetailWithHistory}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="확정 일정 상세"
              className="animate-screen-in w-full max-w-[340px] rounded-[24px] bg-white p-5 shadow-[0_12px_36px_rgba(25,25,24,0.18)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2 pb-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[0.72rem] font-bold text-[#166534]">
                    <CalendarCheck2 className="h-3 w-3" />
                    {formatConfirmedLabel(
                      confirmedDetailMeeting.confirmedSchedule.startDate,
                      confirmedDetailMeeting.confirmedSchedule.endDate
                    )}
                  </span>
                  <h3 className="mt-2 text-[1.15rem] font-extrabold tracking-[-0.02em] text-[#191918]">
                    {confirmedDetailMeeting.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeConfirmedDetailWithHistory}
                  aria-label="닫기"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8A867E] transition hover:bg-[#F2EFEA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-[#ECE8E1] bg-[#FAFAF8] p-3.5 text-[0.9rem]">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                  <div>
                    <p className="text-[0.72rem] font-semibold text-[#8A867E]">시간</p>
                    <p className="font-semibold text-[#191918]">
                      {confirmedDetailMeeting.confirmedSchedule.time || '아직 정해지지 않았어요'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                  <div>
                    <p className="text-[0.72rem] font-semibold text-[#8A867E]">장소</p>
                    <p className="font-semibold text-[#191918]">
                      {confirmedDetailMeeting.confirmedSchedule.place || '아직 정해지지 않았어요'}
                    </p>
                  </div>
                </div>
              </div>

              {user.isLeader && (
                <button
                  type="button"
                  onClick={() => {
                    const id = confirmedDetailMeeting.id;
                    closeConfirmedDetailWithHistory();
                    setConfirmEditMeetingId(id);
                  }}
                  className="mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#191918] text-[0.9rem] font-semibold text-white transition hover:bg-[#2c2c2a] active:scale-[0.98]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  시간·장소 수정하기
                </button>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* 대표자 전용 확정 일정 수정 모달 */}
      <ConfirmScheduleModal
        isOpen={confirmEditMeeting !== null}
        initialSchedule={confirmEditMeeting?.confirmedSchedule ?? null}
        onClose={() => setConfirmEditMeetingId(null)}
        onSave={async (schedule) => {
          if (!confirmEditMeeting) return;
          await onSaveConfirmedSchedule(confirmEditMeeting.id, schedule);
        }}
      />
    </div>
  );
}
