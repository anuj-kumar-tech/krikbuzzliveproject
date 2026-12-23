import { ListOrdered, Sparkles } from 'lucide-react';

const getBallBadge = (ball) => {
  if (ball.isWicket) return { text: 'W', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
  if (ball.extrasType === 'wide') return { text: 'WD', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  if (ball.extrasType === 'no_ball') return { text: 'NB', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  if (ball.extrasType === 'bye') return { text: `${ball.extras}B`, cls: 'bg-slate-700/60 text-slate-200 border-slate-600' };
  if (ball.extrasType === 'leg_bye') return { text: `${ball.extras}LB`, cls: 'bg-slate-700/60 text-slate-200 border-slate-600' };
  if (ball.runs === 6) return { text: '6', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50' };
  if (ball.runs === 4) return { text: '4', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/40' };
  return { text: String(ball.runs), cls: 'bg-pitch-800 text-slate-200 border-pitch-700' };
};

export default function CommentaryFeed({ balls }) {
  const ordered = [...(balls || [])].sort((a, b) => b.seq - a.seq);

  return (
    <div className="card-surface flex flex-col h-[460px]">
      <div className="px-5 py-3.5 border-b border-pitch-800 flex items-center justify-between">
        <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
          <ListOrdered className="h-4 w-4 text-turf-400" />
          Ball-by-Ball Commentary
        </h2>
        <span className="text-xs font-mono text-slate-400">{ordered.length} balls</span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-pitch-800/70 px-4">
        {ordered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 text-slate-400">
            <Sparkles className="h-8 w-8 text-pitch-600 mb-2" />
            <p className="text-sm font-medium text-slate-300">No deliveries recorded yet</p>
            <p className="text-xs text-slate-500 mt-1">Live ball updates will stream here automatically.</p>
          </div>
        ) : (
          ordered.map((ball) => {
            const badge = getBallBadge(ball);
            return (
              <article key={ball.seq} className="py-3.5 flex items-start gap-3">
                <div className="flex flex-col items-center gap-1 shrink-0 w-12">
                  <span className="font-mono text-[11px] font-semibold text-slate-400">
                    {ball.over}.{ball.ball}
                  </span>
                  <span
                    className={`h-7 min-w-[32px] px-1.5 rounded-full border font-mono text-xs font-bold flex items-center justify-center ${badge.cls}`}
                  >
                    {badge.text}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-0.5">
                    <span className="truncate font-medium text-slate-300">
                      {ball.bowler} to {ball.batsman}
                    </span>
                    <span className="font-mono text-slate-500 shrink-0">#{ball.seq}</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-snug">
                    {ball.commentary || ball.aiCommentary || `${ball.runs} run(s) scored.`}
                  </p>
                  {ball.aiCommentary && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-turf-400 mt-1">
                      <Sparkles className="h-2.5 w-2.5" /> AI Commentary
                    </span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
