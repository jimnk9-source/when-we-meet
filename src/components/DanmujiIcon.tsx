interface DanmujiIconProps {
  className?: string;
}

/**
 * 노란 단무지 조각 일러스트
 */
export function DanmujiIcon({ className = 'h-14 w-14' }: DanmujiIconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* 뒤쪽 단무지 조각 */}
      <g transform="rotate(-12 28 34)">
        <circle cx="28" cy="34" r="18" fill="#F6C915" stroke="#E0A800" strokeWidth="2" />
        <circle cx="28" cy="34" r="13.5" fill="#FFE45E" />
        <path
          d="M19 27C21.5 23.8 25.2 22 29 22"
          stroke="#FFF5B8"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      {/* 앞쪽 단무지 조각 (표정 포함) */}
      <g transform="rotate(8 39 36)">
        <circle cx="38" cy="36" r="17.5" fill="#FFD92E" stroke="#E0A800" strokeWidth="2" />
        <circle cx="38" cy="36" r="13" fill="#FFEC7A" />
        <path
          d="M29 28.5C31.5 25.6 34.8 24.3 38 24.3"
          stroke="#FFF8CC"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* 귀여운 눈과 입 */}
        <circle cx="33.5" cy="35.5" r="1.6" fill="#5A4300" />
        <circle cx="42.5" cy="35.5" r="1.6" fill="#5A4300" />
        <path
          d="M35.5 39.2C36.8 40.7 39.2 40.7 40.5 39.2"
          stroke="#5A4300"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <ellipse cx="30.5" cy="38" rx="1.8" ry="1.1" fill="#FF9F7A" opacity="0.7" />
        <ellipse cx="45.5" cy="38" rx="1.8" ry="1.1" fill="#FF9F7A" opacity="0.7" />
      </g>
    </svg>
  );
}
