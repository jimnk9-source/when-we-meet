import { Calendar } from 'lucide-react';

interface MainScreenProps {
  onClickLogin: () => void;
}

export function MainScreen({ onClickLogin }: MainScreenProps) {
  return (
    <div className="animate-screen-in flex min-h-[100svh] flex-col justify-between px-6 pt-16 pb-[max(2rem,env(safe-area-inset-bottom))]">
      {/* 상단 여백 및 타이틀 */}
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#FFF0EC] text-[#FF5A36] shadow-[0_8px_24px_rgba(255,90,54,0.14)]">
          <Calendar className="h-8 w-8 stroke-[2.2]" />
        </div>
        <h1 className="text-[2.25rem] leading-[1.18] font-extrabold tracking-[-0.03em] text-[#191918]">
          제발 좀 만나자
        </h1>
      </div>

      {/* 하단 로그인 버튼 */}
      <div className="w-full pt-8">
        <button
          type="button"
          onClick={onClickLogin}
          className="h-14 w-full cursor-pointer rounded-2xl bg-[#191918] text-[1.05rem] font-semibold tracking-[-0.01em] text-white transition hover:bg-[#2d2d2b] active:scale-[0.98] active:bg-[#2d2d2b]"
        >
          로그인
        </button>
      </div>
    </div>
  );
}
