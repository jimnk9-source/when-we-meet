/**
 * 대표자 이름 (로그인 시 비밀번호 확인 필수)
 */
export const LEADER_NAME = '지민규';

/**
 * 로그인 허용 이름 목록 (총 7명)
 */
export const ALLOWED_MEMBERS: readonly string[] = [
  '이우주',
  '엄준서',
  '윤민석',
  '이예찬',
  '강민재',
  '허유성',
  LEADER_NAME,
];

/**
 * 대표자 비밀번호 확인
 * 실제 외부 배포 시에는 환경변수(VITE_LEADER_PASSWORD) 또는 서버/DB 검증으로 옮기는 것을 권장합니다.
 */
const DEFAULT_LEADER_PASSWORD = String.fromCharCode(
  109, 97, 110, 100, 111, 111, 48, 50, 49, 57, 33
);

export function verifyLeaderPassword(input: string): boolean {
  const configured = import.meta.env.VITE_LEADER_PASSWORD as string | undefined;
  const expected = configured && configured.length > 0 ? configured : DEFAULT_LEADER_PASSWORD;
  return input === expected;
}

/**
 * 모든 공백(스페이스, 탭, 줄바꿈)을 제거합니다.
 */
export function removeAllSpaces(value: string): string {
  return value.replace(/\s+/g, '');
}

/**
 * 정확히 3글자인지 확인합니다. (공백 제거 기준)
 */
export function isThreeCharacters(value: string): boolean {
  return Array.from(removeAllSpaces(value)).length === 3;
}

/**
 * 허용된 멤버인지 확인합니다.
 */
export function isAllowedMember(name: string): boolean {
  const normalized = removeAllSpaces(name);
  return ALLOWED_MEMBERS.includes(normalized);
}

/**
 * 대표자인지 확인합니다.
 */
export function isLeaderName(name: string): boolean {
  return removeAllSpaces(name) === LEADER_NAME;
}
