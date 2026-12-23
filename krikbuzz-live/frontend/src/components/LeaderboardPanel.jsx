import { Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LeaderboardPanel({ leaderboard }) {
  const { user } = useAuth();
  const rows = leaderboard || [];

  return (
    <div className="card-surface flex flex-col h-full">
      <div className="px-5 py-3.5 border-b border-pitch-800 flex items-center justify-between">
        <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
          <Trophy className="h-4 w-4 text-amber-400" />
          Prediction Leaderboard
        </h2>
        <span className="text-xs text-slate-400">{rows.length} fans</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {rows.length === 0 ? (
          <div className="text-center py-10 text-slate-400">
            <Trophy className="h-8 w-8 text-pitch-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-300">No scores on the board yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Submit an over prediction to claim the #1 spot!
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {rows.map((entry) => {
              const isMe = user?._id === entry.userId;
              const rankStyle =
                entry.rank === 1
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                  : entry.rank === 2
                    ? 'bg-slate-400/20 text-slate-200 border-slate-400/40'
                    : entry.rank === 3
                      ? 'bg-orange-500/20 text-orange-300 border-orange-400/40'
                      : 'bg-pitch-800 text-slate-400 border-pitch-700';

              return (
                <li
                  key={entry.userId}
                  className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border transition-colors ${
                    isMe
                      ? 'bg-turf-500/10 border-turf-500/35'
                      : 'bg-pitch-800/50 border-pitch-700/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`h-7 w-7 rounded-full border font-mono text-xs font-bold flex items-center justify-center shrink-0 ${rankStyle}`}
                    >
                      {entry.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {entry.name} {isMe && <span className="text-[11px] text-turf-400">(You)</span>}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {entry.correctPredictions} exact &middot; {entry.totalPredictions} picks
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-turf-400 shrink-0">
                    {entry.totalPoints} <span className="text-[11px] font-normal text-slate-400">pts</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
