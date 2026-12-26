import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { ALLOWED_MEMBERS, LEADER_NAME, removeAllSpaces } from '../config/members';
import { getFirebaseDb } from '../lib/firebase';

const LOCAL_STORAGE_KEY = 'vico_when_we_meet_members_v1';
const LOCAL_CHANGE_EVENT = 'vico_when_we_meet_members_changed';
const FIRESTORE_COLLECTION = 'settings';
const FIRESTORE_DOC_ID = 'members';

export interface MemberDirectory {
  names: string[];
  birthdays: Record<string, string>; // 이름 -> "MMDD" (숫자 4자리)
}

export function normalizeBirthday(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

export function isValidBirthday(raw: string): boolean {
  const cleaned = normalizeBirthday(raw);
  if (cleaned.length !== 4) return false;
  const month = Number(cleaned.slice(0, 2));
  const day = Number(cleaned.slice(2, 4));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  return true;
}

function normalizeNames(raw: unknown): string[] {
  const base = Array.isArray(raw)
    ? raw
        .filter((item): item is string => typeof item === 'string')
        .map((item) => removeAllSpaces(item))
        .filter((item) => Array.from(item).length > 0)
    : [...ALLOWED_MEMBERS];

  const unique = Array.from(new Set(base));
  if (!unique.includes(LEADER_NAME)) {
    unique.push(LEADER_NAME);
  }
  return unique;
}

function normalizeBirthdays(raw: unknown, allowedNames: string[]): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const allowedSet = new Set(allowedNames);
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!allowedSet.has(name) || typeof value !== 'string') continue;
    const cleaned = normalizeBirthday(value);
    if (cleaned.length === 4) {
      result[name] = cleaned;
    }
  }
  return result;
}

function normalizeDirectory(raw: unknown): MemberDirectory {
  // 구버전 배열 형태 마이그레이션 지원
  if (Array.isArray(raw)) {
    return {
      names: normalizeNames(raw),
      birthdays: {},
    };
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const names = normalizeNames(obj.names);
    const birthdays = normalizeBirthdays(obj.birthdays, names);
    return { names, birthdays };
  }
  return {
    names: normalizeNames(ALLOWED_MEMBERS),
    birthdays: {},
  };
}

function readLocalDirectory(): MemberDirectory {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const initial: MemberDirectory = {
        names: normalizeNames(ALLOWED_MEMBERS),
        birthdays: {},
      };
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return normalizeDirectory(JSON.parse(raw));
  } catch {
    return {
      names: normalizeNames(ALLOWED_MEMBERS),
      birthdays: {},
    };
  }
}

function writeLocalDirectory(directory: MemberDirectory): void {
  const normalized = normalizeDirectory(directory);
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT));
}

export interface SubscribeMembersOptions {
  onData: (directory: MemberDirectory) => void;
  onError?: (error: Error) => void;
}

/**
 * 로그인 가능한 사람 목록과 각 친구의 생일(MMDD)을 실시간 구독합니다.
 */
export function subscribeMemberDirectory({
  onData,
  onError,
}: SubscribeMembersOptions): () => void {
  const db = getFirebaseDb();

  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          onData(normalizeDirectory(null));
          return;
        }
        onData(normalizeDirectory(snap.data()));
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error('멤버 목록을 불러오지 못했습니다.'));
      }
    );
  }

  onData(readLocalDirectory());

  const handleLocalChange = () => {
    onData(readLocalDirectory());
  };
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) {
      onData(readLocalDirectory());
    }
  };

  window.addEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    window.removeEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
    window.removeEventListener('storage', handleStorageEvent);
  };
}

/**
 * 로그인 가능한 사람 목록과 생일 정보를 저장합니다.
 */
export async function saveMemberDirectory(directory: MemberDirectory): Promise<void> {
  const normalized = normalizeDirectory(directory);
  const db = getFirebaseDb();

  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID), {
      names: normalized.names,
      birthdays: normalized.birthdays,
      updatedAt: Date.now(),
    });
    return;
  }

  writeLocalDirectory(normalized);
}
