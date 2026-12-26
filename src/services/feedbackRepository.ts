import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';

const LOCAL_STORAGE_KEY = 'vico_when_we_meet_feedbacks_v1';
const LOCAL_CHANGE_EVENT = 'vico_when_we_meet_feedbacks_changed';
const FIRESTORE_COLLECTION = 'feedbacks';

export interface FeedbackItem {
  id: string;
  author: string;
  message: string;
  createdAt: number;
}

function readLocalFeedbacks(): FeedbackItem[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is FeedbackItem =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.author === 'string' &&
          typeof item.message === 'string' &&
          typeof item.createdAt === 'number'
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function writeLocalFeedbacks(items: FeedbackItem[]): void {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT));
}

export interface SubscribeFeedbacksOptions {
  onData: (items: FeedbackItem[]) => void;
  onError?: (error: Error) => void;
}

/**
 * 참여자가 남긴 의견 목록을 실시간 구독합니다 (대표자용).
 */
export function subscribeFeedbacks({
  onData,
  onError,
}: SubscribeFeedbacksOptions): () => void {
  const db = getFirebaseDb();

  if (db) {
    const q = query(collection(db, FIRESTORE_COLLECTION), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        const list: FeedbackItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            author: typeof data.author === 'string' ? data.author : '익명',
            message: typeof data.message === 'string' ? data.message : '',
            createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
          };
        });
        onData(list);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error('의견 목록을 불러오지 못했습니다.'));
      }
    );
  }

  onData(readLocalFeedbacks());

  const handleLocalChange = () => {
    onData(readLocalFeedbacks());
  };
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) {
      onData(readLocalFeedbacks());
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
 * 참여자가 대표자에게 의견을 전송합니다.
 */
export async function submitFeedback(author: string, message: string): Promise<void> {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new Error('의견 내용을 입력해주세요.');
  }

  const db = getFirebaseDb();
  const createdAt = Date.now();

  if (db) {
    await addDoc(collection(db, FIRESTORE_COLLECTION), {
      author,
      message: trimmed,
      createdAt,
    });
    return;
  }

  const current = readLocalFeedbacks();
  const next: FeedbackItem = {
    id: `fb_${createdAt}_${Math.random().toString(36).slice(2, 7)}`,
    author,
    message: trimmed,
    createdAt,
  };
  writeLocalFeedbacks([next, ...current]);
}

/**
 * 대표자가 확인한 의견을 삭제합니다.
 */
export async function deleteFeedback(feedbackId: string): Promise<void> {
  const db = getFirebaseDb();

  if (db) {
    await deleteDoc(doc(db, FIRESTORE_COLLECTION, feedbackId));
    return;
  }

  const current = readLocalFeedbacks();
  writeLocalFeedbacks(current.filter((item) => item.id !== feedbackId));
}
