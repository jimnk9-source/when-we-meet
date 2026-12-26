import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';

const LOCAL_STORAGE_KEY = 'vico_when_we_meet_site_settings_v1';
const LOCAL_CHANGE_EVENT = 'vico_when_we_meet_site_settings_changed';
const FIRESTORE_COLLECTION = 'settings';
const FIRESTORE_DOC_ID = 'site';

export type MainIconType = 'danmuji' | 'calendar' | 'custom';

export interface SiteSettings {
  title: string;
  subtitle: string;
  iconType: MainIconType;
  customImage: string;
  backgroundImage: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  title: '단무지 모임',
  subtitle: '되는 날만 콕 집어 올리면 끝',
  iconType: 'danmuji',
  customImage: '',
  backgroundImage: '',
};

function normalizeSiteSettings(raw: unknown): SiteSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SITE_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim()
      : DEFAULT_SITE_SETTINGS.title;

  const subtitle =
    typeof obj.subtitle === 'string'
      ? obj.subtitle.trim()
      : DEFAULT_SITE_SETTINGS.subtitle;

  const iconType: MainIconType =
    obj.iconType === 'calendar' || obj.iconType === 'custom' || obj.iconType === 'danmuji'
      ? obj.iconType
      : 'danmuji';

  const customImage = typeof obj.customImage === 'string' ? obj.customImage : '';
  const backgroundImage = typeof obj.backgroundImage === 'string' ? obj.backgroundImage : '';

  return {
    title,
    subtitle,
    iconType: iconType === 'custom' && !customImage ? 'danmuji' : iconType,
    customImage,
    backgroundImage,
  };
}

function readLocalSiteSettings(): SiteSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SITE_SETTINGS };
    return normalizeSiteSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

function writeLocalSiteSettings(settings: SiteSettings): void {
  const normalized = normalizeSiteSettings(settings);
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(normalized));
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT));
}

export interface SubscribeSiteSettingsOptions {
  onData: (settings: SiteSettings) => void;
  onError?: (error: Error) => void;
}

/**
 * 캐시된 메인 화면 설정을 즉시 반환합니다 (초기 로딩 깜빡임 방지).
 */
export function getCachedSiteSettings(): SiteSettings {
  return readLocalSiteSettings();
}

/**
 * 메인 화면 제목 및 대표 그림 설정을 실시간 구독합니다.
 */
export function subscribeSiteSettings({
  onData,
  onError,
}: SubscribeSiteSettingsOptions): () => void {
  const db = getFirebaseDb();

  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        const next = snap.exists()
          ? normalizeSiteSettings(snap.data())
          : { ...DEFAULT_SITE_SETTINGS };
        try {
          window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        onData(next);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error('사이트 설정을 불러오지 못했습니다.'));
      }
    );
  }

  onData(readLocalSiteSettings());

  const handleLocalChange = () => {
    onData(readLocalSiteSettings());
  };
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) {
      onData(readLocalSiteSettings());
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
 * 대표자가 설정한 메인 제목과 그림을 저장합니다.
 */
export async function saveSiteSettings(settings: SiteSettings): Promise<void> {
  const normalized = normalizeSiteSettings(settings);
  const db = getFirebaseDb();

  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID), {
      title: normalized.title,
      subtitle: normalized.subtitle,
      iconType: normalized.iconType,
      customImage: normalized.customImage,
      backgroundImage: normalized.backgroundImage,
      updatedAt: Date.now(),
    });
    return;
  }

  writeLocalSiteSettings(normalized);
}
