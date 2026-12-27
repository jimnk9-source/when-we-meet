/**
 * 년-월 식별자 (예: "2027-01")
 */
export type YearMonth = `${number}-${string}`;

/**
 * 멤버 이름 -> 가능한 날짜("YYYY-MM-DD") 배열 매핑
 */
export type AvailabilityMap = Record<string, string[]>;

/**
 * 대표자가 확정한 최종 일정 정보
 */
export interface ConfirmedSchedule {
  startDate: string; // "YYYY-MM-DD"
  endDate: string;   // "YYYY-MM-DD" (당일이면 startDate와 동일)
  time?: string;
  place?: string;
}

/**
 * 하나의 만남(카드) 데이터
 */
export interface Meeting {
  id: string;
  title: string;
  months: YearMonth[];
  members?: string[];
  availability: AvailabilityMap;
  confirmedSchedule?: ConfirmedSchedule | null;
  createdAt: number;
  updatedAt: number;
}

export interface MeetingInput {
  title: string;
  months: YearMonth[];
  members?: string[];
}

export interface UserSession {
  name: string;
  isLeader: boolean;
}

export type StorageMode = 'firebase' | 'local';
