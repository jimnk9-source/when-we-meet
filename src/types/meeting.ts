/**
 * 년-월 식별자 (예: "2027-01")
 */
export type YearMonth = `${number}-${string}`;

/**
 * 멤버 이름 -> 가능한 날짜("YYYY-MM-DD") 배열 매핑
 */
export type AvailabilityMap = Record<string, string[]>;

/**
 * 하나의 만남(카드) 데이터
 */
export interface Meeting {
  id: string;
  title: string;
  months: YearMonth[];
  availability: AvailabilityMap;
  createdAt: number;
  updatedAt: number;
}

export interface MeetingInput {
  title: string;
  months: YearMonth[];
}

export interface UserSession {
  name: string;
  isLeader: boolean;
}

export type StorageMode = 'firebase' | 'local';
