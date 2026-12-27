import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarScreen } from './components/CalendarScreen';
import { LoginScreen } from './components/LoginScreen';
import { MainScreen } from './components/MainScreen';
import { MeetingEditorModal } from './components/MeetingEditorModal';
import { MeetingListScreen } from './components/MeetingListScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ALLOWED_MEMBERS } from './config/members';
import {
  createMeeting,
  deleteMeeting,
  saveConfirmedSchedule,
  saveMemberAvailability,
  subscribeMeetings,
  updateMeeting,
} from './services/meetingRepository';
import {
  saveMemberDirectory,
  subscribeMemberDirectory,
  type MemberDirectory,
} from './services/memberRepository';
import {
  deleteFeedback,
  submitFeedback,
  subscribeFeedbacks,
  type FeedbackItem,
} from './services/feedbackRepository';
import { saveNotice, subscribeNotice, type NoticeContent } from './services/noticeRepository';
import {
  getCachedSiteSettings,
  saveSiteSettings,
  subscribeSiteSettings,
  type SiteSettings,
} from './services/siteSettingsRepository';
import type { Meeting, MeetingInput, UserSession } from './types/meeting';

type Screen = 'main' | 'login' | 'meetings' | 'calendar' | 'settings';

interface HistoryState {
  appScreen: Screen;
  meetingId: string | null;
}

const SESSION_STORAGE_KEY = 'vico_when_we_meet_session_v1';

function loadSavedSession(): UserSession | null {
  try {
    const raw =
      window.localStorage.getItem(SESSION_STORAGE_KEY) ??
      window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    if (parsed && typeof parsed.name === 'string' && typeof parsed.isLeader === 'boolean') {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(parsed));
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const initialSession = loadSavedSession();
  const [user, setUser] = useState<UserSession | null>(initialSession);
  const [screen, setScreen] = useState<Screen>(initialSession ? 'meetings' : 'main');
  const userRef = useRef<UserSession | null>(initialSession);
  userRef.current = user;
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [directory, setDirectory] = useState<MemberDirectory>({
    names: [...ALLOWED_MEMBERS],
    birthdays: {},
  });
  const [notice, setNotice] = useState<NoticeContent>({ title: '', text: '' });
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    getCachedSiteSettings()
  );
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [loadingMeetings, setLoadingMeetings] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);

  useEffect(() => {
    setLoadingMeetings(true);
    const unsubscribeMeetings = subscribeMeetings({
      onData: (list) => {
        setMeetings(list);
        setLoadingMeetings(false);
        setSyncError(null);
      },
      onError: (err) => {
        setSyncError(err.message);
        setLoadingMeetings(false);
      },
    });
    const unsubscribeMembers = subscribeMemberDirectory({
      onData: (nextDir) => {
        setDirectory(nextDir);
      },
      onError: (err) => {
        setSyncError(err.message);
      },
    });
    const unsubscribeNotice = subscribeNotice({
      onData: (nextNotice) => {
        setNotice(nextNotice);
      },
    });
    const unsubscribeSiteSettings = subscribeSiteSettings({
      onData: (nextSettings) => {
        setSiteSettings(nextSettings);
        document.title = nextSettings.title;
      },
    });
    return () => {
      unsubscribeMeetings();
      unsubscribeMembers();
      unsubscribeNotice();
      unsubscribeSiteSettings();
    };
  }, []);

  useEffect(() => {
    if (!user?.isLeader) {
      setFeedbacks([]);
      return;
    }
    return subscribeFeedbacks({
      onData: (items) => {
        setFeedbacks(items);
      },
    });
  }, [user?.isLeader]);

  // 브라우저/모바일 뒤로가기 버튼과 화면 전환 동기화
  useEffect(() => {
    const currentState = window.history.state as HistoryState | null;
    if (!currentState?.appScreen) {
      const initialState: HistoryState = {
        appScreen: userRef.current ? 'meetings' : 'main',
        meetingId: null,
      };
      window.history.replaceState(initialState, '');
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as HistoryState | null;
      if (userRef.current) {
        if (state?.appScreen === 'calendar' && state.meetingId) {
          setSelectedMeetingId(state.meetingId);
          setScreen('calendar');
        } else if (state?.appScreen === 'settings') {
          setSelectedMeetingId(null);
          setScreen('settings');
        } else {
          setSelectedMeetingId(null);
          setScreen('meetings');
        }
        return;
      }

      if (state?.appScreen === 'login') {
        setScreen('login');
      } else {
        setSelectedMeetingId(null);
        setScreen('main');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback(
    (nextScreen: Screen, nextMeetingId: string | null = null, replace = false) => {
      const state: HistoryState = { appScreen: nextScreen, meetingId: nextMeetingId };
      if (replace) {
        window.history.replaceState(state, '');
      } else {
        window.history.pushState(state, '');
      }
      setSelectedMeetingId(nextMeetingId);
      setScreen(nextScreen);
    },
    []
  );

  const visibleMeetings = user
    ? user.isLeader
      ? meetings
      : meetings.filter(
          (m) => !m.members || m.members.length === 0 || m.members.includes(user.name)
        )
    : [];

  const selectedMeeting = visibleMeetings.find((m) => m.id === selectedMeetingId) ?? null;

  const handleLoginSuccess = (session: UserSession) => {
    setUser(session);
    userRef.current = session;
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    navigateTo('meetings', null, true);
  };

  const handleLogout = () => {
    setUser(null);
    userRef.current = null;
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    navigateTo('main', null, true);
  };

  const handleSaveMeeting = async (input: MeetingInput, meetingId?: string) => {
    if (meetingId) {
      await updateMeeting(meetingId, input);
    } else {
      await createMeeting(input);
    }
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    await deleteMeeting(meetingId);
    if (selectedMeetingId === meetingId) {
      navigateTo('meetings', null, true);
    }
  };

  const handleBackToMeetings = () => {
    const state = window.history.state as HistoryState | null;
    if (state?.appScreen === 'calendar' || state?.appScreen === 'settings') {
      window.history.back();
    } else {
      navigateTo('meetings', null, true);
    }
  };

  const handleBackToMain = () => {
    const state = window.history.state as HistoryState | null;
    if (state?.appScreen === 'login') {
      window.history.back();
    } else {
      navigateTo('main', null, true);
    }
  };

  const openCreateModal = () => {
    setEditingMeeting(null);
    setEditorOpen(true);
  };

  const openEditModal = (meeting: Meeting) => {
    setEditingMeeting(meeting);
    setEditorOpen(true);
  };

  return (
    <div className="min-h-[100svh] w-full bg-[#F2EFE9]">
      {/* 모바일 세로 화면 기준 프레임 (PC에서는 중앙 정렬) */}
      <div className="mx-auto min-h-[100svh] w-full max-w-[430px] bg-[#FAFAF8] shadow-[0_0_40px_rgba(25,25,24,0.06)]">
        {syncError && (
          <div className="bg-[#FDECEC] px-4 py-2 text-center text-[0.82rem] font-medium text-[#C82E33]">
            {syncError}
          </div>
        )}

        {screen === 'main' && (
          <MainScreen
            siteSettings={siteSettings}
            onClickLogin={() => navigateTo('login')}
          />
        )}

        {screen === 'login' && (
          <LoginScreen
            directory={directory}
            onBack={handleBackToMain}
            onLoginSuccess={handleLoginSuccess}
          />
        )}

        {screen === 'meetings' && user && (
          <MeetingListScreen
            user={user}
            meetings={visibleMeetings}
            notice={notice}
            feedbacks={feedbacks}
            loading={loadingMeetings}
            onSelectMeeting={(meeting) => navigateTo('calendar', meeting.id)}
            onCreateMeeting={openCreateModal}
            onEditMeeting={openEditModal}
            onSaveConfirmedSchedule={saveConfirmedSchedule}
            onSaveNotice={saveNotice}
            onSubmitFeedback={(message) => submitFeedback(user.name, message)}
            onDeleteFeedback={deleteFeedback}
            onOpenSettings={() => navigateTo('settings')}
            onLogout={handleLogout}
          />
        )}

        {screen === 'calendar' && user && selectedMeeting && (
          <CalendarScreen
            user={user}
            meeting={selectedMeeting}
            allowedMembers={directory.names}
            onBack={handleBackToMeetings}
            onEditMeeting={() => openEditModal(selectedMeeting)}
            onSaveAvailability={(dates) =>
              saveMemberAvailability(selectedMeeting.id, user.name, dates)
            }
            onSaveConfirmedSchedule={(schedule) =>
              saveConfirmedSchedule(selectedMeeting.id, schedule)
            }
          />
        )}

        {screen === 'calendar' && user && !selectedMeeting && (
          <MeetingListScreen
            user={user}
            meetings={visibleMeetings}
            notice={notice}
            feedbacks={feedbacks}
            loading={loadingMeetings}
            onSelectMeeting={(meeting) => navigateTo('calendar', meeting.id)}
            onCreateMeeting={openCreateModal}
            onEditMeeting={openEditModal}
            onSaveConfirmedSchedule={saveConfirmedSchedule}
            onSaveNotice={saveNotice}
            onSubmitFeedback={(message) => submitFeedback(user.name, message)}
            onDeleteFeedback={deleteFeedback}
            onOpenSettings={() => navigateTo('settings')}
            onLogout={handleLogout}
          />
        )}
        {screen === 'settings' && user && (
          <SettingsScreen
            directory={directory}
            siteSettings={siteSettings}
            onBack={handleBackToMeetings}
            onSaveDirectory={saveMemberDirectory}
            onSaveSiteSettings={saveSiteSettings}
          />
        )}
      </div>

      {/* 대표자 전용 만남 추가/편집 모달 */}
      <MeetingEditorModal
        isOpen={editorOpen}
        initialMeeting={editingMeeting}
        allowedMembers={directory.names}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveMeeting}
        onDelete={handleDeleteMeeting}
      />
    </div>
  );
}
