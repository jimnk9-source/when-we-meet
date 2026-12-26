import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';

const LOCAL_STORAGE_KEY = 'vico_when_we_meet_notice_v1';
const LOCAL_CHANGE_EVENT = 'vico_when_we_meet_notice_changed';
const FIRESTORE_COLLECTION = 'settings';
const FIRESTORE_DOC_ID = 'notice';

function readLocalNotice(): string {
  try {
    return window.localStorage.getItem(LOCAL_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeLocalNotice(text: string): void {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, text);
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT));
}

export interface SubscribeNoticeOptions {
  onData: (text: string) => void;
  onError?: (error: Error) => void;
}

/**
 * 상단 물음표(?) 안내 멘트를 실시간 구독합니다.
 */
export function subscribeNotice({ onData, onError }: SubscribeNoticeOptions): () => void {
  const db = getFirebaseDb();

  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          onData('');
          return;
        }
        const data = snap.data();
        onData(typeof data.text === 'string' ? data.text : '');
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error('안내 멘트를 불러오지 못했습니다.'));
      }
    );
  }

  onData(readLocalNotice());

  const handleLocalChange = () => {
    onData(readLocalNotice());
  };
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) {
      onData(readLocalNotice());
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
 * 대표자가 작성한 안내 멘트를 저장합니다.
 */
export async function saveNotice(text: string): Promise<void> {
  const trimmed = text.trim();
  const db = getFirebaseDb();

  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID), {
      text: trimmed,
      updatedAt: Date.now(),
    });
    return;
  }

  writeLocalNotice(trimmed);
}
