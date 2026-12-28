import { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Compass,
  Heart,
  Moon,
  MessageSquareHeart,
  Settings as SettingsIcon,
  Sparkles,
  Trophy,
} from 'lucide-react';

import DataService from './services/DataService';
import { formKeyFor, noteSaveEnd, noteSaveStart } from './lib/draftGuard';
import { isCouple, statusOf } from './lib/constants';
import { daysTogether } from './lib/milestones';
import BackgroundDecor from './components/BackgroundDecor';
import BottomNav from './components/BottomNav';
import Brand from './components/Brand';
import Sidebar from './components/Sidebar';
import Onboarding from './components/Onboarding';
import CoupleTab from './components/CoupleTab';
import PlayTab from './components/PlayTab';
import TarotTab from './components/TarotTab';
import PhotoboothTab from './components/PhotoboothTab';
import LeaderboardTab from './components/LeaderboardTab';
import DiscoverTab from './components/DiscoverTab';
import SettingsTab from './components/SettingsTab';
import CouncilTab from './components/CouncilTab';

import Toast from './components/Toast';
import OfflineBanner from './components/OfflineBanner';
import AnniversaryModal from './components/AnniversaryModal';

const TAB_META = {
  couple: { id: 'couple', label: 'Tình trạng cặp đôi', short: 'Cặp đôi', icon: Heart },
  play: { id: 'play', label: 'Câu hỏi & Trò chơi', short: 'Trò chơi', icon: Sparkles },
  council: { id: 'council', label: 'Hội đồng tư vấn', short: 'Hội đồng', icon: MessageSquareHeart, badge: 'Mới' },
  tarot: { id: 'tarot', label: 'Bói Tarot', short: 'Tarot', icon: Moon, badge: 'Mới' },
  photobooth: { id: 'photobooth', label: 'Photobooth', short: 'Ảnh', icon: Camera, badge: 'Mới' },
  leaderboard: { id: 'leaderboard', label: 'Bảng xếp hạng', short: 'Xếp hạng', icon: Trophy, badge: 'Mới' },
  discover: { id: 'discover', label: 'Khám phá', short: 'Khám phá', icon: Compass },
  settings: { id: 'settings', label: 'Cài đặt', short: 'Cài đặt', icon: SettingsIcon },
};

const FEATURE_TABS = ['tarot', 'photobooth', 'leaderboard'];

import { AuthProvider, useAuth } from './contexts/AuthContext';
import AuthScreen from './components/AuthScreen';
import LegalPage, { resolveLegalRoute } from './components/LegalPage';
export default function App() {
  const [pathname, setPathname] = useState(() =>
    typeof window === 'undefined' ? '/' : window.location.pathname
  );
  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const navigate = useCallback((to) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
      setPathname(to);
      window.scrollTo(0, 0);
    }
  }, []);
  const legalType = resolveLegalRoute(pathname);
  if (legalType) return <LegalPage type={legalType} onNavigate={navigate} />;
  return (
    <AuthProvider>
      <OfflineBanner />
      <Gate onNavigate={navigate} />
    </AuthProvider>
  );
}
function Gate({ onNavigate }) {
  const { authLoading, user } = useAuth();
  if (authLoading) return <p>Đang đăng nhập…</p>;
  return user ? <Workspace key={user.id} id={user.id} onNavigate={onNavigate} /> : <AuthScreen onNavigate={onNavigate} />;
}
function Workspace({ id, onNavigate }) {
  const { signOut } = useAuth();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState(false);
  const lock = useRef(false);
  const version = useRef(0);
  const { user, checklist, intimacy, tarotCount, photoStats } = data || { user: {} };
  const [settings, setSettings] = useState(() => DataService.getSettings());
  const [toast, setToast] = useState(null);
  const [anniversaryOpen, setAnniversaryOpen] = useState(false);

  const couple = isCouple(user.status);
  const [tab, setTab] = useState(null);
  const groups = useMemo(() => {
    const primary = couple ? [TAB_META.couple, TAB_META.play, TAB_META.council] : [TAB_META.play, TAB_META.council];
    return [
      { title: 'Không gian', items: primary },
      { title: 'Giải trí', items: [TAB_META.tarot, TAB_META.photobooth, TAB_META.leaderboard] },
      { title: 'Khác', items: [TAB_META.discover, TAB_META.settings] },
    ];
  }, [couple]);

  const mobileTabs = useMemo(
    () =>
      (couple
        ? ['couple', 'play', 'council', 'discover', 'settings']
        : ['play', 'council', 'discover', 'settings']
      ).map((id) => TAB_META[id]),
    [couple],
  );

  useEffect(() => {
    if (!couple && tab === 'couple') setTab('play');
  }, [couple, tab]);

  const notify = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  const departed = useRef(null);
  const pending = useRef(false);
  const loading = useRef(false);
  const reload = useCallback(async () => {
    const n = ++version.current;
    loading.current = true;
    setFailed(false);
    try {
      const next = await DataService.snapshot(id);
      if (n !== version.current) return;
      if (departed.current && next.user.couple?.id === departed.current) throw Error('Stale membership');
      setData(next);
      setTab((t) => t ?? (next.user.couple ? 'couple' : 'play'));
    } catch {
      if (n === version.current) {
        setFailed(true);
        notify('Không tải được dữ liệu. Hãy kiểm tra kết nối.', 'error');
      }
    } finally {
      if (n === version.current) {
        loading.current = false;
        if (pending.current) {
          pending.current = false;
          void reload();
        }
      }
    }
  }, [id, notify]);
  const sync = useCallback(() => {
    if (document.hidden) return;
    if (lock.current || loading.current) pending.current = true;
    else void reload();
  }, [reload]);
  const leave = useCallback((cid) => {
    departed.current = cid;
    setData(null);
    setAnniversaryOpen(false);
    setPair(false);
    return reload();
  }, [reload]);
  const cid = user.couple?.id;
  useEffect(() => {
    if (user.id) return DataService.watchCouple(id, cid, sync, leave);
  }, [id, user.id, cid, sync, leave]);
  useEffect(() => {
    reload();
    window.addEventListener('focus', sync);
    const timer = setInterval(sync, 15000);
    return () => {
      version.current++;
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [reload, sync]);
  const run = useCallback(
    async (action, message, opts) => {
      if (lock.current) return false;
      lock.current = true;
      setBusy(true);
      const save = noteSaveStart();
      version.current++;
      try {
        await action();
        notify(message);
        await reload();
        // opts.saveKeys scopes the ACK: only a save bound to a submitted
        // form (opts.formEl) may clear that form's draft flag; every other
        // action passes [] and clears nothing.
        noteSaveEnd(save.token, true, opts?.saveKeys ?? []);
        return true;
      } catch {
        notify('Không thể lưu. Kiểm tra kết nối và thử lại.', 'error');
        await reload();
        noteSaveEnd(save.token, false, opts?.saveKeys ?? []);
        return false;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [notify, reload],
  );
  const handleUnpaired = () => leave(cid);

  // Form-bound saves pass the submitted <form> element so the draft-guard
  // ACK clears exactly that form's flag — never another form's.
  const saveKeysFor = (form) => (form ? [formKeyFor(form)] : []);
  const handleOnboard = async (patch, form) => {
    if (await run(() => DataService.saveUser(patch), 'Đã lưu hồ sơ', { saveKeys: saveKeysFor(form) })) {
      setPair(false);
      setTab(patch.status === 'partner' ? 'couple' : 'play');
    } else setPair(false);
  };
  const handleToggleTask = (id) =>
    run(() => DataService.toggleChecklistItem(checklist.find((i) => i.id === id)), 'Đã cập nhật hoạt động');
  const handleAddTask = (text, form) =>
    run(() => DataService.addChecklistItem(user.couple.id, text), 'Đã thêm hoạt động', { saveKeys: saveKeysFor(form) });
  const handleRemoveTask = (id) => run(() => DataService.removeChecklistItem(id), 'Đã xoá hoạt động');
  const handleCardDone = useCallback(() => run(() => DataService.activity('card'), 'Đã ghi nhận thẻ bài'), [run]);
  const handleStripDone = useCallback(() => run(() => DataService.activity('photo'), 'Đã ghi nhận dải ảnh'), [run]);
  const handleTarotSession = useCallback(
    (session, form) =>
      run(() => DataService.addTarotSession(session, user.couple?.id), 'Đã lưu phiên Tarot', {
        saveKeys: saveKeysFor(form),
      }),
    [run, user.couple?.id],
  );
  const handleSaveProfile = (patch, form) =>
    run(() => DataService.saveUser(patch), 'Đã lưu thay đổi', { saveKeys: saveKeysFor(form) });
  const handleQuickStatus = (status) => (status === 'partner' ? setPair(true) : handleSaveProfile({ status }));
  const handleSaveSettings = useCallback((patch) => {
    setSettings(DataService.saveSettings(patch));
  }, []);

  const handleReset = () => {
    DataService.resetAll();
    setSettings(DataService.getSettings());
    notify('Đã đặt lại cài đặt máy');
  };
  const feedback = <Toast toast={toast} onClose={() => setToast(null)} />;
  const logout = (
    <button
      className="p-3 text-sm text-cocoa-500"
      onClick={() => signOut().catch(() => notify('Không thể đăng xuất', 'error'))}
    >
      Đăng xuất
    </button>
  );
  if (!data)
    return (
      <div className="p-10 text-center">
        {failed ? (
          <>
            <p role="alert">Không tải được dữ liệu mới. Hãy kiểm tra kết nối.</p>
            <button type="button" className="mt-3 rounded-xl bg-blush-600 px-4 py-2 text-white" onClick={reload}>
              Thử lại
            </button>
          </>
        ) : (
          <p role="status">Đang tải…</p>
        )}
        {logout}
        {feedback}
      </div>
    );
  if (!user.onboarded || pair)
    return (
      <>
        <BackgroundDecor />
        <Onboarding pairing={pair} initialName={user.name} onDone={handleOnboard} />
        {pair && (
          <button className="fixed top-4 left-4" onClick={() => setPair(false)}>
            Quay lại
          </button>
        )}
        {logout}
        {feedback}
      </>
    );
  const days = daysTogether(user.startDate);
  const doneTasks = checklist.filter((item) => item.done).length;
  const mobileActive = FEATURE_TABS.includes(tab) ? 'discover' : tab;
  const goDiscover = () => setTab('discover');

  return (
    <div inert={busy ? '' : undefined} aria-busy={busy}>
      <div className="relative min-h-screen">
        <BackgroundDecor />

        <Sidebar groups={groups} active={tab} onChange={setTab} user={user} points={intimacy.points} />

        <div className="md:pl-[264px]">
          <header className="sticky top-0 z-20 border-b border-white/60 bg-cream/85 backdrop-blur-xl md:hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <Brand compact />
              {couple ? (
                <span className="flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-[11.5px] font-semibold text-blush-500 shadow-card ring-1 ring-white">
                  <Heart className="h-3 w-3" fill="currentColor" strokeWidth={0} />
                  {days} ngày
                </span>
              ) : (
                <span className="flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-[11.5px] font-semibold text-lilac-500 shadow-card ring-1 ring-white">
                  {statusOf(user.status).emoji} {statusOf(user.status).label}
                </span>
              )}
            </div>
          </header>

          <main className="mx-auto w-full max-w-5xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 md:max-w-[1020px] md:px-8 md:pb-12 md:pt-8">
            {tab === 'couple' && couple && (
              <div className="mb-4">
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-blush-400">
                  Không gian của hai đứa
                </p>
                <h1 className="font-display text-xl font-bold text-cocoa-800">
                  Chào {user.name}
                  {user.partnerName ? ` & ${user.partnerName}` : ''} 👋
                </h1>
              </div>
            )}

            <div key={tab} className={tab === 'council' ? '' : 'animate-fade-up'}>
              {tab === 'couple' && couple && (
                <CoupleTab
                  user={user}
                  checklist={checklist}
                  intimacy={intimacy}
                  onToggle={handleToggleTask}
                  onAdd={handleAddTask}
                  onRemove={handleRemoveTask}
                  onPreviewAnniversary={() => setAnniversaryOpen(true)}
                  onGoSettings={() => setTab('settings')}
                />
              )}

              {tab === 'play' && <PlayTab user={user} onCardDone={handleCardDone} />}

              {tab === 'council' && <CouncilTab onIntimacyChange={reload} />}

              {tab === 'tarot' && (
                <TarotTab
                  user={user}
                  key={cid || 'solo'}
                  onDelete={(sessionId) => run(() => DataService.deleteTarotSession(sessionId), 'Đã xóa lượt Tarot')}
                  onSession={handleTarotSession}
                  onBack={goDiscover}
                />
              )}

              {tab === 'photobooth' && (
                <PhotoboothTab
                  settings={settings}
                  onSaveSettings={handleSaveSettings}

                  onStripDone={handleStripDone}
                  notify={notify}
                  onBack={goDiscover}
                />
              )}

              {tab === 'leaderboard' && (
                <LeaderboardTab
                  notify={notify}
                  user={user}
                  points={intimacy.points}
                  doneTasks={doneTasks}
                  onOpenSettings={() => setTab('settings')}
                  onBack={goDiscover}
                />
              )}

              {tab === 'discover' && <DiscoverTab onOpen={setTab} />}

              {tab === 'settings' && (
                <>
                  {logout}
                  <SettingsTab
                    user={user}
                    intimacy={intimacy}
                    checklist={checklist}
                    tarotCount={tarotCount}
                    photoCount={photoStats.count}
                    onSaveProfile={handleSaveProfile}
                    onQuickStatus={handleQuickStatus}
                    onReset={handleReset}
                    onUnpaired={handleUnpaired}
                    onNavigate={onNavigate}
                    notify={notify}
                  />
                </>
              )}
            </div>
          </main>
        </div>

        <BottomNav tabs={mobileTabs} active={mobileActive} onChange={setTab} />
        <Toast toast={toast} onClose={() => setToast(null)} />
        {anniversaryOpen && couple && <AnniversaryModal user={user} onClose={() => setAnniversaryOpen(false)} />}
      </div>
      {busy && <p className="fixed top-1 left-1/2 z-50 bg-white p-2">Đang lưu…</p>}
    </div>
  );
}
