import { useState } from 'react';
import { AlertCircle, ListOrdered, MessageSquare, Sparkles, Target, Trophy } from 'lucide-react';
import { useMatchSocket } from '../hooks/useMatchSocket';
import ScoreboardCard from '../components/ScoreboardCard';
import CommentaryFeed from '../components/CommentaryFeed';
import PredictionsPanel from '../components/PredictionsPanel';
import LeaderboardPanel from '../components/LeaderboardPanel';
import FanChatPanel from '../components/FanChatPanel';
import AskMatchPanel from '../components/AskMatchPanel';

const TABS = [
  { id: 'commentary', label: 'Commentary', icon: ListOrdered },
  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask the Match', icon: Sparkles },
];

export default function DashboardPage() {
  const matchId = 'demo';
  const [activeTab, setActiveTab] = useState('commentary');

  const {
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    connectionStatus,
    initialLoading,
    error,
    refreshLeaderboard,
  } = useMatchSocket(matchId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-sm text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <ScoreboardCard scoreboard={scoreboard} connectionStatus={connectionStatus} />

      {/* Mobile Tab Switcher */}
      <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Match centre sections">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                active
                  ? 'bg-turf-500/15 border-turf-500/40 text-turf-300'
                  : 'bg-pitch-900 border-pitch-700 text-slate-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Main Responsive Dashboard Grid */}
      {initialLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-4 h-[460px] bg-pitch-900 rounded-2xl border border-pitch-800" />
          <div className="lg:col-span-4 h-[460px] bg-pitch-900 rounded-2xl border border-pitch-800" />
          <div className="lg:col-span-4 h-[460px] bg-pitch-900 rounded-2xl border border-pitch-800" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`lg:col-span-4 ${activeTab !== 'commentary' ? 'hidden lg:block' : ''}`}>
            <CommentaryFeed balls={balls} />
          </div>
          <div className={`lg:col-span-4 ${activeTab !== 'chat' ? 'hidden lg:block' : ''}`}>
            <FanChatPanel matchId={matchId} messages={chatMessages} />
          </div>
          <div className={`lg:col-span-4 ${activeTab !== 'ask' ? 'hidden lg:block' : ''}`}>
            <AskMatchPanel matchId={matchId} />
          </div>
        </div>
      )}

      {/* Predictions & Leaderboard Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <PredictionsPanel
            matchId={matchId}
            scoreboard={scoreboard}
            onPredicted={refreshLeaderboard}
          />
        </div>
        <div className="lg:col-span-5">
          <LeaderboardPanel leaderboard={leaderboard} />
        </div>
      </div>

      {/* Quick Legend */}
      <div className="hidden sm:flex items-center justify-center gap-6 text-[11px] text-slate-500 pt-2">
        <span className="inline-flex items-center gap-1.5">
          <Target className="h-3.5 w-3.5 text-turf-500/70" /> Lock predictions before over starts
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5 text-amber-500/70" /> Live leaderboard auto-updates
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-turf-500/70" /> AI commentary never blocks live balls
        </span>
      </div>
    </div>
  );
}
