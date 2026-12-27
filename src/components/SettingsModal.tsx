import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Cake, Calendar, Check, ImagePlus, Plus, Sparkles, Users, X } from 'lucide-react';
import { useHistoryBackClose } from '../hooks/useHistoryBackClose';
import { LEADER_NAME, isThreeCharacters, removeAllSpaces } from '../config/members';
import {
  isValidBirthday,
  normalizeBirthday,
  type MemberDirectory,
} from '../services/memberRepository';
import type { MainIconType, SiteSettings } from '../services/siteSettingsRepository';
import { DanmujiIcon } from './DanmujiIcon';

interface SettingsModalProps {
  isOpen: boolean;
  directory: MemberDirectory;
  siteSettings: SiteSettings;
  onClose: () => void;
  onSaveDirectory: (next: MemberDirectory) => Promise<void>;
  onSaveSiteSettings: (next: SiteSettings) => Promise<void>;
}

/**
 * 업로드한 이미지를 Firestore 저장용 작은 정사각 이미지(최대 240px)로 변환합니다.
 */
function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('올바른 이미지 파일이 아닙니다.'));
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('이미지 처리에 실패했습니다.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * 배경 이미지를 비율을 유지한 채 축소·압축해 Firestore 1MB 문서 제한을 안전하게 지킵니다.
 */
function resizeBackgroundToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('올바른 이미지 파일이 아닙니다.'));
      img.onload = () => {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('이미지 처리에 실패했습니다.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/webp', 0.72);
        if (dataUrl.length > 450_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 700_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.5);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsModal({
  isOpen,
  directory,
  siteSettings,
  onClose,
  onSaveDirectory,
  onSaveSiteSettings,
}: SettingsModalProps) {
  const [siteTitleDraft, setSiteTitleDraft] = useState(siteSettings.title);
  const [siteSubtitleDraft, setSiteSubtitleDraft] = useState(siteSettings.subtitle);
  const [siteIconDraft, setSiteIconDraft] = useState<MainIconType>(siteSettings.iconType);
  const [siteCustomImageDraft, setSiteCustomImageDraft] = useState(siteSettings.customImage);
  const [siteBgImageDraft, setSiteBgImageDraft] = useState(siteSettings.backgroundImage);
  const [savingSite, setSavingSite] = useState(false);
  const [savedSiteNotice, setSavedSiteNotice] = useState(false);
  const [siteError, setSiteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [newBirthdayInput, setNewBirthdayInput] = useState('');
  const [birthdayDrafts, setBirthdayDrafts] = useState<Record<string, string>>({});
  const [savedNoticeName, setSavedNoticeName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isComposingRef = useRef(false);

  const closeWithHistory = useHistoryBackClose(isOpen, 'settingsModalOpen', onClose);

  useEffect(() => {
    if (!isOpen) return;
    setSiteTitleDraft(siteSettings.title);
    setSiteSubtitleDraft(siteSettings.subtitle);
    setSiteIconDraft(siteSettings.iconType);
    setSiteCustomImageDraft(siteSettings.customImage);
    setSiteBgImageDraft(siteSettings.backgroundImage);
    setSiteError(null);
    setSavedSiteNotice(false);
  }, [isOpen, siteSettings]);

  if (!isOpen) return null;

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setSiteError(null);
      const dataUrl = await resizeImageToDataUrl(file);
      setSiteCustomImageDraft(dataUrl);
      setSiteIconDraft('custom');
    } catch (err) {
      setSiteError(err instanceof Error ? err.message : '이미지 업로드에 실패했어요.');
    }
  };

  const handleBgImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setSiteError(null);
      const dataUrl = await resizeBackgroundToDataUrl(file);
      setSiteBgImageDraft(dataUrl);
    } catch (err) {
      setSiteError(err instanceof Error ? err.message : '배경 사진 업로드에 실패했어요.');
    }
  };

  const handleSaveSite = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = siteTitleDraft.trim();
    if (!trimmedTitle) {
      setSiteError('메인 제목을 입력해주세요.');
      return;
    }

    try {
      setSavingSite(true);
      setSiteError(null);
      await onSaveSiteSettings({
        title: trimmedTitle,
        subtitle: siteSubtitleDraft.trim(),
        iconType: siteIconDraft,
        customImage: siteCustomImageDraft,
        backgroundImage: siteBgImageDraft,
      });
      setSavedSiteNotice(true);
      window.setTimeout(() => {
        setSavedSiteNotice(false);
      }, 1500);
    } catch (err) {
      console.error('메인 설정 저장 실패:', err);
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      const message = err instanceof Error ? err.message : '';
      if (code === 'permission-denied' || message.includes('permission')) {
        setSiteError('저장 권한이 없어요. Firebase 규칙에서 settings/site 쓰기를 허용해주세요.');
      } else if (
        code === 'invalid-argument' ||
        code === 'resource-exhausted' ||
        message.includes('size') ||
        message.includes('exceeds')
      ) {
        setSiteError('사진 용량이 너무 커요. 더 작은 사진으로 다시 시도해주세요.');
      } else {
        setSiteError(`메인 설정 저장 중 문제가 발생했어요.${code ? ` (${code})` : ''}`);
      }
    } finally {
      setSavingSite(false);
    }
  };

  const { names: allowedMembers, birthdays } = directory;

  const handleInputChange = (raw: string) => {
    setError(null);
    if (isComposingRef.current) {
      setNameInput(raw);
      return;
    }
    const stripped = removeAllSpaces(raw);
    setNameInput(Array.from(stripped).slice(0, 3).join(''));
  };

  const handleCompositionEnd = (raw: string) => {
    isComposingRef.current = false;
    const stripped = removeAllSpaces(raw);
    setNameInput(Array.from(stripped).slice(0, 3).join(''));
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = removeAllSpaces(nameInput);
    const cleanedBirthday = normalizeBirthday(newBirthdayInput);

    if (!cleaned) {
      setError('추가할 이름을 입력해주세요.');
      return;
    }
    if (!isThreeCharacters(cleaned)) {
      setError('이름은 3글자로 입력해주세요.');
      return;
    }
    if (allowedMembers.includes(cleaned)) {
      setError('이미 등록된 이름이에요.');
      return;
    }
    if (cleanedBirthday && !isValidBirthday(cleanedBirthday)) {
      setError('생일은 4자리 날짜(예: 0219)로 입력해주세요.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const nextBirthdays = { ...birthdays };
      if (cleanedBirthday) {
        nextBirthdays[cleaned] = cleanedBirthday;
      }
      await onSaveDirectory({
        names: [...allowedMembers, cleaned],
        birthdays: nextBirthdays,
      });
      setNameInput('');
      setNewBirthdayInput('');
    } catch {
      setError('저장 중 문제가 발생했어요.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (target: string) => {
    if (target === LEADER_NAME) return;
    try {
      setSaving(true);
      setError(null);
      const nextBirthdays = { ...birthdays };
      delete nextBirthdays[target];
      await onSaveDirectory({
        names: allowedMembers.filter((name) => name !== target),
        birthdays: nextBirthdays,
      });
    } catch {
      setError('삭제 중 문제가 발생했어요.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBirthday = async (memberName: string) => {
    const draft = birthdayDrafts[memberName] ?? birthdays[memberName] ?? '';
    const cleaned = normalizeBirthday(draft);

    if (!cleaned) {
      setError(`${memberName}의 생일 4자리(예: 0219)를 입력해주세요.`);
      return;
    }
    if (!isValidBirthday(cleaned)) {
      setError('올바른 생일 4자리(예: 0219)로 입력해주세요.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await onSaveDirectory({
        names: allowedMembers,
        birthdays: {
          ...birthdays,
          [memberName]: cleaned,
        },
      });
      setBirthdayDrafts((prev) => {
        const copy = { ...prev };
        delete copy[memberName];
        return copy;
      });
      setSavedNoticeName(memberName);
      window.setTimeout(() => {
        setSavedNoticeName((curr) => (curr === memberName ? null : curr));
      }, 1500);
    } catch {
      setError('생일 저장 중 문제가 발생했어요.');
    } finally {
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
        aria-label="설정"
        className="animate-sheet-up max-h-[86svh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] bg-[#FAFAF8] px-5 pt-5 pb-[max(1.75rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4">
          <h3 className="text-[1.2rem] font-bold tracking-[-0.02em] text-[#191918]">
            설정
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

        {/* 메인 화면 설정 (제목 & 대표 그림) */}
        <section className="mb-4 rounded-[22px] border border-[#E7E3DC] bg-white p-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-[#FF5A36]" />
            <h4 className="text-[0.98rem] font-bold text-[#191918]">
              메인 화면 설정
            </h4>
          </div>

          <form onSubmit={handleSaveSite} className="mt-3 space-y-3.5">
            <div>
              <label className="block pb-1.5 text-[0.78rem] font-semibold text-[#6B6963]">
                메인 제목
              </label>
              <input
                type="text"
                maxLength={24}
                value={siteTitleDraft}
                onChange={(e) => {
                  setSiteError(null);
                  setSiteTitleDraft(e.target.value);
                }}
                placeholder="단무지 모임"
                className="h-11 w-full rounded-xl border border-[#E2DED6] bg-[#FAFAF8] px-3 text-[0.94rem] font-semibold text-[#191918] outline-none transition placeholder:font-normal placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:bg-white"
              />
            </div>

            <div>
              <label className="block pb-1.5 text-[0.78rem] font-semibold text-[#6B6963]">
                한 줄 소개
              </label>
              <input
                type="text"
                maxLength={40}
                value={siteSubtitleDraft}
                onChange={(e) => {
                  setSiteError(null);
                  setSiteSubtitleDraft(e.target.value);
                }}
                placeholder="비워두면 표시되지 않아요"
                className="h-11 w-full rounded-xl border border-[#E2DED6] bg-[#FAFAF8] px-3 text-[0.9rem] font-medium text-[#191918] outline-none transition placeholder:font-normal placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:bg-white"
              />
            </div>

            <div>
              <span className="block pb-1.5 text-[0.78rem] font-semibold text-[#6B6963]">
                메인 그림
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setSiteIconDraft('danmuji')}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[0.78rem] font-semibold transition active:scale-95 ${
                    siteIconDraft === 'danmuji'
                      ? 'border-[#FF5A36] bg-[#FFF8D6] text-[#191918]'
                      : 'border-[#E7E3DC] bg-[#FAFAF8] text-[#6B6963] hover:bg-[#F3F0EA]'
                  }`}
                >
                  <DanmujiIcon className="h-7 w-7" />
                  단무지
                </button>

                <button
                  type="button"
                  onClick={() => setSiteIconDraft('calendar')}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[0.78rem] font-semibold transition active:scale-95 ${
                    siteIconDraft === 'calendar'
                      ? 'border-[#FF5A36] bg-[#FFF0EC] text-[#FF5A36]'
                      : 'border-[#E7E3DC] bg-[#FAFAF8] text-[#6B6963] hover:bg-[#F3F0EA]'
                  }`}
                >
                  <Calendar className="h-6 w-6" />
                  캘린더
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border py-2.5 text-[0.78rem] font-semibold transition active:scale-95 ${
                    siteIconDraft === 'custom' && siteCustomImageDraft
                      ? 'border-[#FF5A36] bg-[#FFF0EC] text-[#191918]'
                      : 'border-[#E7E3DC] bg-[#FAFAF8] text-[#6B6963] hover:bg-[#F3F0EA]'
                  }`}
                >
                  {siteCustomImageDraft ? (
                    <img
                      src={siteCustomImageDraft}
                      alt="업로드된 이미지"
                      className="h-6 w-6 rounded-md object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-6 w-6" />
                  )}
                  사진 올리기
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </div>

            <div>
              <span className="block pb-1.5 text-[0.78rem] font-semibold text-[#6B6963]">
                배경 사진 (은은하게 표시)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E7E3DC] bg-[#FAFAF8] px-3 text-[0.82rem] font-semibold text-[#191918] transition hover:bg-[#F3F0EA] active:scale-95"
                >
                  <ImagePlus className="h-4 w-4 text-[#FF5A36]" />
                  {siteBgImageDraft ? '배경 사진 변경' : '배경 사진 올리기'}
                </button>
                {siteBgImageDraft && (
                  <button
                    type="button"
                    onClick={() => setSiteBgImageDraft('')}
                    className="h-10 cursor-pointer rounded-xl bg-[#FDECEC] px-3 text-[0.8rem] font-semibold text-[#E5484D] transition hover:bg-[#FAD4D4] active:scale-95"
                  >
                    지우기
                  </button>
                )}
              </div>
              <input
                ref={bgFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleBgImageUpload}
                className="hidden"
              />
            </div>

            {siteError && (
              <p role="alert" className="text-[0.82rem] font-medium text-[#E5484D]">
                {siteError}
              </p>
            )}

            {/* 메인 화면 실시간 미리보기 */}
            <div className="rounded-2xl border border-[#ECE8E1] bg-[#FAFAF8] p-4">
              <div className="flex items-center justify-between pb-2.5">
                <span className="text-[0.74rem] font-semibold text-[#8A867E]">
                  미리보기
                </span>
                <span className="text-[0.7rem] text-[#A39E95]">첫 화면 반영</span>
              </div>
              <div className="relative flex flex-col items-center overflow-hidden rounded-xl border border-[#ECE8E1] bg-white px-4 py-5 text-center shadow-[0_2px_8px_rgba(25,25,24,0.03)]">
                {siteBgImageDraft && (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    <img
                      src={siteBgImageDraft}
                      alt=""
                      className="h-full w-full object-cover object-center opacity-30"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-[#FAFAF8]/72 via-[#FAFAF8]/46 to-[#FAFAF8]/82" />
                  </div>
                )}
                <div className="relative flex flex-col items-center">
                {siteIconDraft === 'custom' && siteCustomImageDraft ? (
                  <div className="mb-3 flex h-14 w-14 items-center justify-center overflow-hidden rounded-[18px] border border-[#E7E3DC] bg-white shadow-[0_4px_12px_rgba(25,25,24,0.08)]">
                    <img
                      src={siteCustomImageDraft}
                      alt="미리보기 아이콘"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : siteIconDraft === 'calendar' ? (
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[16px] border border-[#FFDCD3] bg-[#FFF0EC] text-[#FF5A36]">
                    <Calendar className="h-6 w-6 stroke-[2.2]" />
                  </div>
                ) : (
                  <div className="mb-3 flex h-14 w-14 -rotate-3 items-center justify-center rounded-[18px] border border-[#F5E59C] bg-[#FFF8D6] shadow-[0_4px_12px_rgba(235,188,24,0.16)]">
                    <DanmujiIcon className="h-9 w-9 rotate-3" />
                  </div>
                )}

                <p className="text-[1.2rem] leading-tight font-extrabold tracking-[-0.03em] text-[#191918]">
                  {siteTitleDraft.trim() || '단무지 모임'}
                </p>
                {siteSubtitleDraft.trim() && (
                  <p className="mt-1 text-[0.76rem] font-medium text-[#7A766E]">
                    {siteSubtitleDraft.trim()}
                  </p>
                )}

                <div className="mt-3 inline-flex items-center gap-1 rounded-xl border border-[#ECE8E1] bg-[#FAFAF8] px-2 py-1.5">
                  {[
                    { label: '목', day: '14', active: false },
                    { label: '금', day: '15', active: true },
                    { label: '토', day: '16', active: true },
                    { label: '일', day: '17', active: false },
                  ].map((d) => (
                    <div
                      key={d.day}
                      className={`flex w-6 flex-col items-center rounded-md py-0.5 ${
                        d.active
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-white text-[#9A968E]'
                      }`}
                    >
                      <span className="text-[0.52rem] font-semibold">{d.label}</span>
                      <span className="text-[0.65rem] font-bold tabular-nums">{d.day}</span>
                    </div>
                  ))}
                </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSite}
              className={`flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl text-[0.88rem] font-semibold transition active:scale-[0.98] disabled:opacity-60 ${
                savedSiteNotice
                  ? 'bg-[#DCFCE7] text-[#166534]'
                  : 'bg-[#191918] text-white hover:bg-[#2c2c2a]'
              }`}
            >
              {savedSiteNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  저장됨
                </>
              ) : savingSite ? (
                '저장 중...'
              ) : (
                '메인 설정 저장'
              )}
            </button>
          </form>
        </section>

        {/* 로그인 가능한 사람 + 생일 관리 */}
        <section className="rounded-[22px] border border-[#E7E3DC] bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4.5 w-4.5 text-[#FF5A36]" />
              <h4 className="text-[0.98rem] font-bold text-[#191918]">
                로그인 가능한 사람
              </h4>
            </div>
            <span className="text-[0.82rem] font-semibold tabular-nums text-[#8A867E]">
              {allowedMembers.length}명
            </span>
          </div>

          <p className="mt-1.5 flex items-center gap-1 text-[0.78rem] text-[#8A867E]">
            <Cake className="h-3.5 w-3.5" />
            각 친구의 생일 4자리 (ex: 0219)를 설정하세요
          </p>

          {/* 멤버 목록 & 생일 입력 */}
          <div className="mt-3.5 divide-y divide-[#F1EDE6]">
            {allowedMembers.map((name) => {
              const isLeader = name === LEADER_NAME;
              const currentSaved = birthdays[name] ?? '';
              const draftValue =
                name in birthdayDrafts ? birthdayDrafts[name] : currentSaved;
              const isDirty = name in birthdayDrafts && birthdayDrafts[name] !== currentSaved;
              const justSaved = savedNoticeName === name;

              return (
                <div key={name} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[0.94rem] font-semibold text-[#191918]">
                      {name}
                    </span>
                    {isLeader && (
                      <span className="shrink-0 rounded-full bg-[#FFF0EC] px-2 py-0.5 text-[0.68rem] font-bold text-[#FF5A36]">
                        대표
                      </span>
                    )}
                  </div>

                  {!isLeader && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={draftValue}
                        onChange={(e) => {
                          setError(null);
                          const cleaned = normalizeBirthday(e.target.value);
                          setBirthdayDrafts((prev) => ({ ...prev, [name]: cleaned }));
                        }}
                        placeholder="0219"
                        aria-label={`${name} 생일`}
                        className="h-9 w-[66px] rounded-lg border border-[#E2DED6] bg-[#FAFAF8] px-2 text-center text-[0.86rem] font-semibold tabular-nums tracking-[0.08em] text-[#191918] outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-[#C0BBB2] focus:border-[#FF5A36] focus:bg-white"
                      />
                      <button
                        type="button"
                        disabled={saving || (!isDirty && currentSaved.length === 4)}
                        onClick={() => handleSaveBirthday(name)}
                        className={`flex h-9 min-w-[44px] cursor-pointer items-center justify-center rounded-lg px-2 text-[0.78rem] font-semibold transition active:scale-95 disabled:opacity-45 ${
                          justSaved
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : isDirty || !currentSaved
                              ? 'bg-[#191918] text-white'
                              : 'bg-[#F3F0EA] text-[#6B6963]'
                        }`}
                      >
                        {justSaved ? <Check className="h-4 w-4" /> : '저장'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRemoveMember(name)}
                        aria-label={`${name} 삭제`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#9A968E] transition hover:bg-[#FDECEC] hover:text-[#E5484D] disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 새 멤버 추가 폼 */}
          <form onSubmit={handleAddMember} className="mt-4 flex gap-2 border-t border-[#F1EDE6] pt-4">
            <input
              type="text"
              inputMode="text"
              autoComplete="off"
              value={nameInput}
              onChange={(e) => handleInputChange(e.target.value)}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => handleCompositionEnd(e.currentTarget.value)}
              placeholder="이름 (3글자)"
              className="h-11 min-w-0 flex-1 rounded-xl border border-[#E2DED6] bg-[#FAFAF8] px-3 text-[0.92rem] font-medium text-[#191918] outline-none transition placeholder:text-[#B5B0A8] focus:border-[#191918] focus:bg-white"
            />
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={newBirthdayInput}
              onChange={(e) => {
                setError(null);
                setNewBirthdayInput(normalizeBirthday(e.target.value));
              }}
              placeholder="생일"
              aria-label="새 친구 생일"
              className="h-11 w-[70px] shrink-0 rounded-xl border border-[#E2DED6] bg-[#FAFAF8] px-2 text-center text-[0.9rem] font-semibold tabular-nums text-[#191918] outline-none transition placeholder:font-normal placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:bg-white"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#191918] px-3.5 text-[0.9rem] font-semibold text-white transition hover:bg-[#2c2c2a] active:scale-95 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              추가
            </button>
          </form>

          {error && (
            <p role="alert" className="mt-2.5 px-1 text-[0.84rem] font-medium text-[#E5484D]">
              {error}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
