import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import {
  isLeaderName,
  isThreeCharacters,
  removeAllSpaces,
  verifyLeaderPassword,
} from '../config/members';
import {
  normalizeBirthday,
  type MemberDirectory,
} from '../services/memberRepository';
import type { UserSession } from '../types/meeting';

interface LoginScreenProps {
  directory: MemberDirectory;
  onBack: () => void;
  onLoginSuccess: (session: UserSession) => void;
}

export function LoginScreen({ directory, onBack, onLoginSuccess }: LoginScreenProps) {
  const [nameInput, setNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [birthdayInput, setBirthdayInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isComposingRef = useRef(false);

  const normalizedName = removeAllSpaces(nameInput);
  const charCount = Array.from(normalizedName).length;
  const requiresPassword = isLeaderName(normalizedName);
  const requiresBirthday =
    !requiresPassword &&
    charCount === 3 &&
    directory.names.includes(normalizedName);

  const resetAuthFields = () => {
    setPasswordInput('');
    setBirthdayInput('');
  };

  const handleNameChange = (raw: string) => {
    setError(null);
    const stripped = removeAllSpaces(raw);
    const chars = Array.from(stripped);
    if (isComposingRef.current) {
      if (chars.length > 3) {
        setNameInput(chars.slice(0, 3).join(''));
      } else {
        setNameInput(raw);
      }
      return;
    }
    const trimmedToThree = chars.slice(0, 3).join('');
    if (trimmedToThree !== normalizedName) {
      resetAuthFields();
    }
    setNameInput(trimmedToThree);
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionEnd = (raw: string) => {
    isComposingRef.current = false;
    const stripped = removeAllSpaces(raw);
    const trimmedToThree = Array.from(stripped).slice(0, 3).join('');
    if (trimmedToThree !== normalizedName) {
      resetAuthFields();
    }
    setNameInput(trimmedToThree);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = removeAllSpaces(nameInput);

    if (!cleaned) {
      setError('이름을 입력해주세요.');
      return;
    }

    if (!isThreeCharacters(cleaned)) {
      setError('이름은 공백 없이 정확히 3글자로 입력해주세요.');
      return;
    }

    if (!directory.names.includes(cleaned) && !isLeaderName(cleaned)) {
      setError('등록되지 않은 이름이에요. 다시 확인해주세요.');
      return;
    }

    if (isLeaderName(cleaned)) {
      if (!passwordInput) {
        setError('대표자 비밀번호를 입력해주세요.');
        return;
      }
      if (!verifyLeaderPassword(passwordInput)) {
        setError('비밀번호가 일치하지 않아요.');
        return;
      }
    } else {
      const expectedBirthday = directory.birthdays[cleaned];
      if (!expectedBirthday) {
        setError('대표자가 아직 생일을 설정하지 않았어요.');
        return;
      }
      const cleanedBirthday = normalizeBirthday(birthdayInput);
      if (!cleanedBirthday) {
        setError('생일을 입력해주세요.');
        return;
      }
      if (cleanedBirthday !== expectedBirthday) {
        setError('생일이 일치하지 않아요. 다시 확인해주세요.');
        return;
      }
    }

    onLoginSuccess({
      name: cleaned,
      isLeader: isLeaderName(cleaned),
    });
  };

  return (
    <div className="animate-screen-in flex min-h-[100svh] flex-col bg-[#FAFAF8]">
      {/* 상단 바 */}
      <header className="flex h-14 items-center px-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="뒤로 가기"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#191918] transition hover:bg-[#EEEBE5] active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      </header>

      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col justify-between px-6 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        <div>
          <h2 className="text-[1.65rem] leading-[1.28] font-bold tracking-[-0.025em] text-[#191918]">
            {requiresBirthday ? '생일을 입력해주세요' : '이름을 입력해주세요'}
          </h2>

          {/* 이름 입력 필드 */}
          <div className="mt-8">
            <div className="flex items-center justify-between px-1 pb-2">
              <label htmlFor="member-name" className="text-[0.85rem] font-semibold text-[#6B6963]">
                이름
              </label>
              <span
                className={`text-[0.8rem] font-medium tabular-nums ${
                  charCount === 3 ? 'text-[#FF5A36]' : 'text-[#9A968E]'
                }`}
              >
                {Math.min(charCount, 3)} / 3
              </span>
            </div>
            <input
              id="member-name"
              type="text"
              inputMode="text"
              maxLength={3}
              autoComplete="off"
              autoFocus
              value={nameInput}
              onChange={(e) => handleNameChange(e.target.value)}
              onCompositionStart={handleCompositionStart}
              onCompositionEnd={(e) => handleCompositionEnd(e.currentTarget.value)}
              placeholder="ex) 홍길동"
              className="h-14 w-full rounded-2xl border border-[#E2DED6] bg-white px-4 text-center text-[1.2rem] font-bold tracking-[0.25em] text-[#191918] outline-none transition placeholder:text-[1rem] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#B5B0A8] focus:border-[#191918] focus:ring-2 focus:ring-[#191918]/10"
            />
          </div>

          {/* 일반 친구 생일 입력칸 (등록된 이름 입력 시 노출) */}
          {requiresBirthday && (
            <div className="animate-screen-in mt-5">
              <div className="px-1 pb-2">
                <label htmlFor="member-birthday" className="text-[0.85rem] font-semibold text-[#191918]">
                  생일
                </label>
              </div>
              <div className="relative">
                <input
                  id="member-birthday"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  value={birthdayInput}
                  onChange={(e) => {
                    setError(null);
                    setBirthdayInput(normalizeBirthday(e.target.value));
                  }}
                  placeholder="생일 4자리 입력"
                  className="h-14 w-full rounded-2xl border border-[#E2DED6] bg-white px-4 text-center text-[1.2rem] font-bold tabular-nums tracking-[0.3em] text-[#191918] outline-none transition placeholder:text-[1rem] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:ring-2 focus:ring-[#FF5A36]/15"
                />
                {!birthdayInput && (
                  <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[0.78rem] font-medium text-[#9A968E]">
                    ex) 0219
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 대표자 비밀번호 입력 (지민규 입력 시 노출) */}
          {requiresPassword && (
            <div className="animate-screen-in mt-5">
              <div className="flex items-center gap-1.5 px-1 pb-2">
                <Lock className="h-3.5 w-3.5 text-[#FF5A36]" />
                <label htmlFor="leader-password" className="text-[0.85rem] font-semibold text-[#191918]">
                  대표자 비밀번호
                </label>
              </div>
              <div className="relative">
                <input
                  id="leader-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => {
                    setError(null);
                    setPasswordInput(e.target.value);
                  }}
                  placeholder="비밀번호를 입력하세요"
                  className="h-14 w-full rounded-2xl border border-[#E2DED6] bg-white pr-12 pl-4 text-[1rem] font-medium text-[#191918] outline-none transition placeholder:text-[#B5B0A8] focus:border-[#FF5A36] focus:ring-2 focus:ring-[#FF5A36]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                  className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl text-[#8A867E] transition hover:bg-[#F3F0EA]"
                >
                  {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                </button>
              </div>
            </div>
          )}

          {/* 에러 메시지 */}
          {error && (
            <p role="alert" className="mt-4 px-1 text-[0.9rem] font-medium text-[#E5484D]">
              {error}
            </p>
          )}
        </div>

        {/* 제출 버튼 */}
        <button
          type="submit"
          className="h-14 w-full cursor-pointer rounded-2xl bg-[#FF5A36] text-[1.05rem] font-semibold text-white transition hover:bg-[#E64927] active:scale-[0.98]"
        >
          로그인
        </button>
      </form>
    </div>
  );
}
