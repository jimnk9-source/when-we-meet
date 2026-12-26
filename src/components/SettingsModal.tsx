import { useRef, useState, type FormEvent } from 'react';
import { Cake, Check, Plus, Users, X } from 'lucide-react';
import { LEADER_NAME, isThreeCharacters, removeAllSpaces } from '../config/members';
import {
  isValidBirthday,
  normalizeBirthday,
  type MemberDirectory,
} from '../services/memberRepository';

interface SettingsModalProps {
  isOpen: boolean;
  directory: MemberDirectory;
  onClose: () => void;
  onSaveDirectory: (next: MemberDirectory) => Promise<void>;
}

export function SettingsModal({
  isOpen,
  directory,
  onClose,
  onSaveDirectory,
}: SettingsModalProps) {
  const [nameInput, setNameInput] = useState('');
  const [newBirthdayInput, setNewBirthdayInput] = useState('');
  const [birthdayDrafts, setBirthdayDrafts] = useState<Record<string, string>>({});
  const [savedNoticeName, setSavedNoticeName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isComposingRef = useRef(false);

  if (!isOpen) return null;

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
      onClick={onClose}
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
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#6B6963] transition hover:bg-[#ECE8E1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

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
