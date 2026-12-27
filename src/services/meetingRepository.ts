import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb, isFirebaseConfigured } from '../lib/firebase';
import type {
  AvailabilityMap,
  ConfirmedSchedule,
  Meeting,
  MeetingInput,
  StorageMode,
  YearMonth,
} from '../types/meeting';
import { sortMonths, toYearMonth } from '../utils/dateUtils';

const LOCAL_STORAGE_KEY = 'vico_when_we_meet_meetings_v1';
const LOCAL_CHANGE_EVENT = 'vico_when_we_meet_meetings_changed';
const FIRESTORE_COLLECTION = 'meetings';

export function getStorageMode(): StorageMode {
  return isFirebaseConfigured ? 'firebase' : 'local';
}

function normalizeMembers(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = Array.from(
    new Set(raw.filter((m): m is string => typeof m === 'string' && m.trim().length > 0))
  );
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeAvailability(raw: unknown): AvailabilityMap {
  if (!raw || typeof raw !== 'object') return {};
  const result: AvailabilityMap = {};
  for (const [name, dates] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(dates)) {
      result[name] = Array.from(
        new Set(dates.filter((d): d is string => typeof d === 'string'))
      ).sort();
    }
  }
  return result;
}

function normalizeConfirmedSchedule(raw: unknown): ConfirmedSchedule | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const startDate = typeof obj.startDate === 'string' ? obj.startDate : '';
  const endDate = typeof obj.endDate === 'string' ? obj.endDate : startDate;
  if (!startDate) return null;
  const [s, e] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
  const time = typeof obj.time === 'string' && obj.time.trim() ? obj.time.trim() : undefined;
  const place = typeof obj.place === 'string' && obj.place.trim() ? obj.place.trim() : undefined;
  return { startDate: s, endDate: e, ...(time ? { time } : {}), ...(place ? { place } : {}) };
}

function createInitialSampleMeetings(): Meeting[] {
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const twoMonthsLater = new Date(now.getFullYear(), now.getMonth() + 2, 1);
  const threeMonthsLater = new Date(now.getFullYear(), now.getMonth() + 3, 1);
  const fourMonthsLater = new Date(now.getFullYear(), now.getMonth() + 4, 1);

  const m1: YearMonth = toYearMonth(nextMonth.getFullYear(), nextMonth.getMonth() + 1);
  const m2: YearMonth = toYearMonth(twoMonthsLater.getFullYear(), twoMonthsLater.getMonth() + 1);
  const m3: YearMonth = toYearMonth(threeMonthsLater.getFullYear(), threeMonthsLater.getMonth() + 1);
  const m4: YearMonth = toYearMonth(fourMonthsLater.getFullYear(), fourMonthsLater.getMonth() + 1);

  const ts = Date.now();
  return [
    {
      id: 'sample-meeting-1',
      title: '신년 모임',
      months: sortMonths([m1, m2]),
      availability: {},
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'sample-meeting-2',
      title: '봄 나들이',
      months: sortMonths([m3, m4]),
      availability: {},
      createdAt: ts + 1,
      updatedAt: ts + 1,
    },
  ];
}

function readLocalMeetings(): Meeting[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seeded = createInitialSampleMeetings();
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && 'id' in item))
      .map((item) => ({
        id: String(item.id),
        title: typeof item.title === 'string' ? item.title : '이름 없는 만남',
        months: Array.isArray(item.months)
          ? sortMonths(item.months.filter((m): m is YearMonth => typeof m === 'string'))
          : [],
        members: normalizeMembers(item.members),
        availability: normalizeAvailability(item.availability),
        confirmedSchedule: normalizeConfirmedSchedule(item.confirmedSchedule),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : 0,
      }))
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

function writeLocalMeetings(meetings: Meeting[]): void {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(meetings));
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT));
}

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `meeting-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface SubscribeOptions {
  onData: (meetings: Meeting[]) => void;
  onError?: (error: Error) => void;
}

/**
 * 만남 목록 및 참여자 날짜 선택 데이터를 실시간 구독합니다.
 */
export function subscribeMeetings({ onData, onError }: SubscribeOptions): () => void {
  const db = getFirebaseDb();

  if (db) {
    const q = query(collection(db, FIRESTORE_COLLECTION), orderBy('createdAt', 'asc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: Meeting[] = snapshot.docs.map((snap) => {
          const data = snap.data();
          const months = Array.isArray(data.months)
            ? sortMonths(data.months.filter((m): m is YearMonth => typeof m === 'string'))
            : [];
          return {
            id: snap.id,
            title: typeof data.title === 'string' ? data.title : '이름 없는 만남',
            months,
            members: normalizeMembers(data.members),
            availability: normalizeAvailability(data.availability),
            confirmedSchedule: normalizeConfirmedSchedule(data.confirmedSchedule),
            createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
            updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
          };
        });
        onData(list);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error('실시간 데이터를 불러오지 못했습니다.'));
      }
    );
  }

  onData(readLocalMeetings());

  const handleLocalChange = () => {
    onData(readLocalMeetings());
  };
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) {
      onData(readLocalMeetings());
    }
  };

  window.addEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    window.removeEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
    window.removeEventListener('storage', handleStorageEvent);
  };
}

export async function createMeeting(input: MeetingInput): Promise<void> {
  const title = input.title.trim();
  const months = sortMonths(input.months);
  const members = normalizeMembers(input.members);
  const now = Date.now();
  const db = getFirebaseDb();

  if (db) {
    await addDoc(collection(db, FIRESTORE_COLLECTION), {
      title,
      months,
      ...(members ? { members } : {}),
      availability: {},
      createdAt: now,
      updatedAt: now,
    });
    return;
  }

  const current = readLocalMeetings();
  const next: Meeting = {
    id: generateLocalId(),
    title,
    months,
    ...(members ? { members } : {}),
    availability: {},
    createdAt: now,
    updatedAt: now,
  };
  writeLocalMeetings([...current, next]);
}

export async function updateMeeting(id: string, input: MeetingInput): Promise<void> {
  const title = input.title.trim();
  const months = sortMonths(input.months);
  const members = normalizeMembers(input.members);
  const now = Date.now();
  const db = getFirebaseDb();

  if (db) {
    await updateDoc(doc(db, FIRESTORE_COLLECTION, id), {
      title,
      months,
      members: members ?? null,
      updatedAt: now,
    });
    return;
  }

  const current = readLocalMeetings();
  const updated = current.map((item) =>
    item.id === id ? { ...item, title, months, members, updatedAt: now } : item
  );
  writeLocalMeetings(updated);
}

export async function deleteMeeting(id: string): Promise<void> {
  const db = getFirebaseDb();

  if (db) {
    await deleteDoc(doc(db, FIRESTORE_COLLECTION, id));
    return;
  }

  const current = readLocalMeetings();
  writeLocalMeetings(current.filter((item) => item.id !== id));
}

/**
 * 특정 멤버의 가능한 날짜 목록을 저장합니다.
 */
export async function saveMemberAvailability(
  meetingId: string,
  memberName: string,
  dates: string[]
): Promise<void> {
  const sortedDates = Array.from(new Set(dates)).sort();
  const now = Date.now();
  const db = getFirebaseDb();

  if (db) {
    await updateDoc(doc(db, FIRESTORE_COLLECTION, meetingId), {
      [`availability.${memberName}`]: sortedDates,
      updatedAt: now,
    });
    return;
  }

  const current = readLocalMeetings();
  const updated = current.map((item) =>
    item.id === meetingId
      ? {
          ...item,
          availability: {
            ...item.availability,
            [memberName]: sortedDates,
          },
          updatedAt: now,
        }
      : item
  );
  writeLocalMeetings(updated);
}

/**
 * 대표자가 확정한 최종 일정(기간·시간·장소)을 저장하거나 해제(null)합니다.
 */
export async function saveConfirmedSchedule(
  meetingId: string,
  schedule: ConfirmedSchedule | null
): Promise<void> {
  const normalized = normalizeConfirmedSchedule(schedule);
  const now = Date.now();
  const db = getFirebaseDb();

  if (db) {
    await updateDoc(doc(db, FIRESTORE_COLLECTION, meetingId), {
      confirmedSchedule: normalized,
      updatedAt: now,
    });
    return;
  }

  const current = readLocalMeetings();
  const updated = current.map((item) =>
    item.id === meetingId
      ? {
          ...item,
          confirmedSchedule: normalized,
          updatedAt: now,
        }
      : item
  );
  writeLocalMeetings(updated);
}
