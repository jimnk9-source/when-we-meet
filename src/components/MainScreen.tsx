import { Calendar } from 'lucide-react';
import type { SiteSettings } from '../services/siteSettingsRepository';
import { DanmujiIcon } from './DanmujiIcon';

interface MainScreenProps {
  siteSettings: SiteSettings;
  onClickLogin: () => void;
}

const PREVIEW_DAYS = [
  { label: '월', day: '11', active: false, rotate: -18, y: -26, scale: 0.84, opacity: 0.25, blur: 2.2 },
  { label: '화', day: '12', active: false, rotate: -12, y: -14, scale: 0.9, opacity: 0.45, blur: 1.4 },
  { label: '수', day: '13', active: false, rotate: -6, y: -5, scale: 0.95, opacity: 0.68, blur: 0.7 },
  { label: '목', day: '14', active: false, rotate: -2, y: -1, scale: 1, opacity: 1, blur: 0 },
  { label: '금', day: '15', active: true, rotate: 0, y: 2, scale: 1.03, opacity: 1, blur: 0 },
  { label: '토', day: '16', active: true, rotate: 0, y: 2, scale: 1.03, opacity: 1, blur: 0 },
  { label: '일', day: '17', active: false, rotate: 2, y: -1, scale: 1, opacity: 1, blur: 0 },
  { label: '월', day: '18', active: false, rotate: 6, y: -5, scale: 0.95, opacity: 0.68, blur: 0.7 },
  { label: '화', day: '19', active: false, rotate: 12, y: -14, scale: 0.9, opacity: 0.45, blur: 1.4 },
  { label: '수', day: '20', active: false, rotate: 18, y: -26, scale: 0.84, opacity: 0.25, blur: 2.2 },
];

export function MainScreen({ siteSettings, onClickLogin }: MainScreenProps) {
  return (
    <div className="animate-screen-in relative flex min-h-[100svh] flex-col justify-between overflow-hidden px-6 pt-16 pb-[max(2rem,env(safe-area-inset-bottom))]">
      {/* 배경 사진 (화면 비율에 맞게 자연스럽게 꽉 채우기) */}
      {siteSettings.backgroundImage ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={siteSettings.backgroundImage}
            alt=""
            className="h-full w-full object-cover object-center opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#FAFAF8]/72 via-[#FAFAF8]/46 to-[#FAFAF8]/82" />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#FFF5C4]/65 blur-3xl"
        />
      )}

      {/* 중앙 타이틀 & 단무지 카드 */}
      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        {siteSettings.iconType === 'custom' && siteSettings.customImage ? (
          <div className="mb-6 flex h-24 w-24 items-center justify-center overflow-hidden rounded-[28px] border-2 border-white bg-white shadow-[0_10px_28px_rgba(25,25,24,0.09)]">
            <img
              src={siteSettings.customImage}
              alt={siteSettings.title}
              className="h-full w-full object-cover"
            />
          </div>
        ) : siteSettings.iconType === 'calendar' ? (
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-[26px] border border-[#FFDCD3] bg-[#FFF0EC] text-[#FF5A36] shadow-[0_10px_26px_rgba(255,90,54,0.14)]">
            <Calendar className="h-9 w-9 stroke-[2.2]" />
          </div>
        ) : (
          <div className="mb-6 flex h-24 w-24 -rotate-3 items-center justify-center rounded-[28px] border border-[#F5E59C] bg-[#FFF8D6] shadow-[0_10px_28px_rgba(235,188,24,0.2)]">
            <DanmujiIcon className="h-16 w-16 rotate-3" />
          </div>
        )}

        <h1 className="text-[2.3rem] leading-[1.15] font-extrabold tracking-[-0.03em] text-[#191918]">
          {siteSettings.title}
        </h1>
        {siteSettings.subtitle && (
          <p className="mt-2.5 text-[0.94rem] font-medium text-[#7A766E]">
            {siteSettings.subtitle}
          </p>
        )}

        {/* 곡선형 미니 캘린더 스트립 (가운데 4개만 선명, 양옆은 살짝 말려 올라가며 블러) */}
        <div
          aria-hidden="true"
          className="relative -mx-6 mt-10 flex w-[calc(100%+3rem)] items-center justify-center overflow-hidden py-6 [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)]"
        >
          <div className="flex items-center justify-center gap-2">
            {PREVIEW_DAYS.map((item) => (
              <div
                key={`${item.label}-${item.day}`}
                style={{
                  transform: `translateY(${item.y}px) rotate(${item.rotate}deg) scale(${item.scale})`,
                  opacity: item.opacity,
                  filter: item.blur > 0 ? `blur(${item.blur}px)` : undefined,
                }}
                className={`flex h-[54px] w-[42px] shrink-0 flex-col items-center justify-center rounded-2xl border transition-transform ${
                  item.active
                    ? 'border-[#BCEFD0] bg-[#DCFCE7] text-[#166534] shadow-[0_4px_14px_rgba(22,101,52,0.12)]'
                    : item.blur === 0
                      ? 'border-[#E9E4DC] bg-white/95 text-[#6B6963] shadow-[0_3px_10px_rgba(25,25,24,0.06)]'
                      : 'border-[#EDE9E2] bg-white/80 text-[#9A968E]'
                }`}
              >
                <span className="text-[0.62rem] font-semibold leading-none">{item.label}</span>
                <span className="mt-1 text-[0.92rem] font-bold leading-none tabular-nums">
                  {item.day}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 하단 로그인 버튼 */}
      <div className="relative w-full pt-8">
        <button
          type="button"
          onClick={onClickLogin}
          className="h-14 w-full cursor-pointer rounded-2xl bg-[#191918] text-[1.05rem] font-semibold tracking-[-0.01em] text-white shadow-[0_6px_18px_rgba(25,25,24,0.16)] transition hover:bg-[#2d2d2b] active:scale-[0.98] active:bg-[#2d2d2b]"
        >
          로그인
        </button>
      </div>
    </div>
  );
}
