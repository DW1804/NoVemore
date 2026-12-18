import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, Compass, Heart, Moon, MessageSquareHeart, Settings as SettingsIcon, Sparkles, Trophy } from 'lucide-react';

import DataService, { PHOTO_POINTS, TAROT_POINTS } from './services/DataService';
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

export default function App() {
  const [user, setUser] = useState(() => DataService.getUser());
  const [checklist, setChecklist] = useState(() => DataService.getChecklist());
  const [intimacy, setIntimacy] = useState(() => DataService.getIntimacy());
  const [settings, setSettings] = useState(() => DataService.getSettings());
  const [tarotCount, setTarotCount] = useState(() => DataService.getTarotHistory().length);
  const [photoStats, setPhotoStats] = useState(() => DataService.getPhotoStats());
  const [toast, setToast] = useState(null);
  const [anniversaryOpen, setAnniversaryOpen] = useState(false);

  const couple = isCouple(user.status);
  const [tab, setTab] = useState(() => (isCouple(DataService.getUser().status) ? 'couple' : 'play'));

  const groups = useMemo(() => {
    const primary = couple ? [TAB_META.couple, TAB_META.play, TAB_META.council] : [TAB_META.play, TAB_META.council];
    return [
      { title: 'Không gian', items: primary },
      { title: 'Giải trí', items: [TAB_META.tarot, TAB_META.photobooth, TAB_META.leaderboard] },
      { title: 'Khác', items: [TAB_META.discover, TAB_META.settings] },
    ];
  }, [couple]);

  const mobileTabs = useMemo(
    () => (couple ? ['couple', 'play', 'council', 'discover', 'settings'] : ['play', 'council', 'discover', 'settings']).map((id) => TAB_META[id]),
    [couple]
  );


  useEffect(() => {
    if (!couple && tab === 'couple') setTab('play');
  }, [couple, tab]);

  const notify = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  const handleOnboard = (data) => {
    const saved = DataService.saveUser({ ...data, onboarded: true });
    setUser(saved);
    setTab(isCouple(saved.status) ? 'couple' : 'play');
    notify(`Chào ${saved.name}, mình bắt đầu nhé!`);
  };

  const handleToggleTask = (id) => {
    const { checklist: nextList, delta } = DataService.toggleChecklistItem(id);
    setChecklist(nextList);
    if (delta !== 0) {
      setIntimacy(DataService.updateIntimacy(delta, delta > 0 ? 'Hoàn thành một hoạt động' : 'Bỏ hoàn thành hoạt động'));
      if (delta > 0) notify(`+${delta} điểm thân thiết`);
    }
  };

  const handleAddTask = (text) => {
    setChecklist(DataService.addChecklistItem(text));
    notify('Đã thêm một việc cho hai đứa');
  };

  const handleRemoveTask = (id) => {
    setChecklist(DataService.removeChecklistItem(id));
    notify('Đã xoá hoạt động', 'info');
  };

  const handleCardDone = () => {
    setIntimacy(DataService.awardCard());
    notify('+10 điểm thân thiết, hai bạn giỏi quá');
  };

  const handleTarotAward = useCallback(() => {
    setIntimacy(DataService.awardTarot());
    notify(`+${TAROT_POINTS} điểm thân thiết từ lượt Tarot`);
  }, [notify]);

  const handleTarotSession = useCallback((session) => {
    DataService.addTarotSession(session);
    setTarotCount(DataService.getTarotHistory().length);
  }, []);

  const handlePhotoAward = useCallback(() => {
    setIntimacy(DataService.awardPhoto());
    notify(`+${PHOTO_POINTS} điểm thân thiết cho dải ảnh mới`);
  }, [notify]);

  const handleStripDone = useCallback((session) => {
    DataService.addPhotoSession(session);
    setPhotoStats(DataService.getPhotoStats());
  }, []);

  const handleSaveProfile = (patch) => {
    const saved = DataService.saveUser(patch);
    setUser(saved);
    notify('Đã lưu thay đổi');
  };

  const handleQuickStatus = (status) => {
    const saved = DataService.saveUser({ status });
    setUser(saved);
    notify(`Đã chuyển sang "${statusOf(status).label}"`, 'info');
  };

  const handleSaveSettings = useCallback((patch) => {
    setSettings(DataService.saveSettings(patch));
  }, []);

  const handleClearApiKey = () => {
    setSettings(DataService.clearApiKey());
    notify('Đã xoá API key, Tarot dùng chế độ có sẵn', 'info');
  };

  const handleReset = () => {
    DataService.resetAll();
    setUser(DataService.getUser());
    setChecklist(DataService.getChecklist());
    setIntimacy(DataService.getIntimacy());
    setSettings(DataService.getSettings());
    setTarotCount(0);
    setPhotoStats(DataService.getPhotoStats());
    notify('Đã đặt lại toàn bộ dữ liệu thử nghiệm', 'info');
  };

  if (!user.onboarded) {
    return (
      <>
        <BackgroundDecor />
        <Onboarding onDone={handleOnboard} />
      </>
    );
  }

  const days = daysTogether(user.startDate);
  const doneTasks = checklist.filter((item) => item.done).length;
  const mobileActive = FEATURE_TABS.includes(tab) ? 'discover' : tab;
  const goDiscover = () => setTab('discover');

  return (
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

        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 md:max-w-[1020px] md:px-8 md:pb-12 md:pt-8">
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

          <div key={tab} className="animate-fade-up">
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

            {tab === 'council' && <CouncilTab onIntimacyChange={setIntimacy} />}


            {tab === 'tarot' && (
              <TarotTab
                user={user}
                apiKey={settings.geminiApiKey}
                model={settings.geminiModel}
                onAward={handleTarotAward}
                onSession={handleTarotSession}
                onOpenSettings={() => setTab('settings')}
                onBack={goDiscover}
              />
            )}

            {tab === 'photobooth' && (
              <PhotoboothTab
                settings={settings}
                onSaveSettings={handleSaveSettings}
                onAward={handlePhotoAward}
                onStripDone={handleStripDone}
                notify={notify}
                onBack={goDiscover}
              />
            )}

            {tab === 'leaderboard' && (
              <LeaderboardTab
                user={user}
                points={intimacy.points}
                doneTasks={doneTasks}
                onOpenSettings={() => setTab('settings')}
                onBack={goDiscover}
              />
            )}

            {tab === 'discover' && <DiscoverTab onOpen={setTab} />}

            {tab === 'settings' && (
              <SettingsTab
                user={user}
                intimacy={intimacy}
                checklist={checklist}
                settings={settings}
                tarotCount={tarotCount}
                photoCount={photoStats.count}
                onSaveProfile={handleSaveProfile}
                onQuickStatus={handleQuickStatus}
                onSaveSettings={handleSaveSettings}
                onClearApiKey={handleClearApiKey}
                onReset={handleReset}
                notify={notify}
              />
            )}
          </div>
        </main>
      </div>

      <BottomNav tabs={mobileTabs} active={mobileActive} onChange={setTab} />
      <Toast toast={toast} onClose={() => setToast(null)} />
      {anniversaryOpen && couple && <AnniversaryModal user={user} onClose={() => setAnniversaryOpen(false)} />}
    </div>
  );
}
