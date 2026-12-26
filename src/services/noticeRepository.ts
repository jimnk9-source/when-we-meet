import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';

const LOCAL_STORAGE_KEY = 'vico_when_we_meet_notice_v1';
const LOCAL_CHANGE_EVENT = 'vico_when_we_meet_notice_changed';
const FIRESTORE_COLLECTION = 'settings';
const FIRESTORE_DOC_ID = 'notice';

export interface NoticeContent {
  title: string;
  text: string;
}

const EMPTY_NOTICE: NoticeContent = { title: '', text: '' };

function readLocalNotice(): NoticeContent {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return EMPTY_NOTICE;
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed) as Partial<NoticeContent>;
      return {
        title: typeof parsed.title === 'string' ? parsed.title : '',
        text: typeof parsed.text === 'string' ? parsed.text : '',
      };
    }
    return { title: '', text: raw };
  } catch {
    return EMPTY_NOTICE;
  }
}

function writeLocalNotice(content: NoticeContent): void {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(content));
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT));
}

export interface SubscribeNoticeOptions {
  onData: (notice: NoticeContent) => void;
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
          onData(EMPTY_NOTICE);
          return;
        }
        const data = snap.data();
        onData({
          title: typeof data.title === 'string' ? data.title : '',
          text: typeof data.text === 'string' ? data.text : '',
        });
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
 * 대표자가 작성한 안내 멘트(제목·내용)를 저장합니다.
 */
export async function saveNotice(content: NoticeContent): Promise<void> {
  const payload: NoticeContent = {
    title: content.title.trim(),
    text: content.text.trim(),
  };
  const db = getFirebaseDb();

  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID), {
      title: payload.title,
      text: payload.text,
      updatedAt: Date.now(),
    });
    return;
  }

  writeLocalNotice(payload);
}
