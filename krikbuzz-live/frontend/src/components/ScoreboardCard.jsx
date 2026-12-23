import { Radio, RefreshCw, WifiOff, Zap } from 'lucide-react';

const getChipStyle = (chip) => {
  if (chip.isWicket) return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  if (chip.extrasType === 'wide' || chip.extrasType === 'no_ball') {
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  }
  if (chip.runs === 6) return 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50';
  if (chip.runs === 4) return 'bg-sky-500/20 text-sky-300 border-sky-400/40';
  if (chip.runs === 0) return 'bg-pitch-800 text-slate-400 border-pitch-700';
  return 'bg-pitch-800 text-slate-100 border-pitch-600';
};

function ConnectionBadge({ status }) {
  if (status === 'connected') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-turf-500/15 border border-turf-500/35 px-3 py-1 text-xs font-semibold text-turf-300"
        aria-live="polite"
      >
        <span className="h-2 w-2 rounded-full bg-turf-400 animate-pulse" />
        LIVE
      </span>
    );
  }
  if (status === 'reconnecting' || status === 'connecting') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 px-3 py-1 text-xs font-semibold text-amber-300"
        aria-live="polite"
      >
        <RefreshCw className="h-3 w-3 animate-spin" />
        {status === 'connecting' ? 'CONNECTING' : 'RECONNECTING'}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/35 px-3 py-1 text-xs font-semibold text-rose-300"
      aria-live="polite"
    >
      <WifiOff className="h-3 w-3" />
      OFFLINE
    </span>
  );
}

export default function ScoreboardCard({ scoreboard, connectionStatus }) {
  if (!scoreboard) {
    return (
      <div className="card-surface p-6 space-y-4 animate-pulse" aria-busy="true" aria-label="Loading scoreboard">
        <div className="h-5 w-48 bg-pitch-800 rounded" />
        <div className="h-12 w-64 bg-pitch-800 rounded" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="h-16 bg-pitch-800 rounded-xl" />
          <div className="h-16 bg-pitch-800 rounded-xl" />
          <div className="h-16 bg-pitch-800 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-turf-500/25 bg-gradient-to-br from-pitch-900 via-pitch-900 to-[#0d1c17] p-5 sm:p-7 shadow-xl"
      aria-label="Live cricket scoreboard"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Radio className="h-3.5 w-3.5 text-turf-400" />
            <span>{scoreboard.format}</span>
            <span>&bull;</span>
            <span>Innings {scoreboard.innings}</span>
            <span>&bull;</span>
            <span className="hidden sm:inline">{scoreboard.venue}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white">{scoreboard.title}</h1>
        </div>
        <ConnectionBadge status={connectionStatus} />
      </div>

      {/* Main Scoreline */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-5 border-b border-pitch-800">
        <div>
          <p className="text-xs uppercase tracking-wider text-turf-400 font-semibold mb-1">
            {scoreboard.battingTeam} Batting <span className="text-slate-500">vs {scoreboard.bowlingTeam}</span>
          </p>
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
              {scoreboard.score}/{scoreboard.wickets}
            </span>
            <span className="font-mono text-xl sm:text-2xl font-semibold text-slate-400">
              ({scoreboard.overs})
            </span>
          </div>
          {scoreboard.target && (
            <p className="text-xs text-amber-300 mt-1.5 font-medium">
              Target: {scoreboard.target} &middot; Need {Math.max(0, scoreboard.target - scoreboard.score)} runs
              {scoreboard.firstInningsSummary?.team
                ? ` (${scoreboard.firstInningsSummary.team}: ${scoreboard.firstInningsSummary.score}/${scoreboard.firstInningsSummary.wickets})`
                : ''}
            </p>
          )}
          {scoreboard.resultText && (
            <p className="text-sm font-semibold text-turf-300 mt-1">{scoreboard.resultText}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl bg-pitch-950/60 border border-pitch-700/80 px-4 py-2.5 min-w-[96px]">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Run Rate</p>
            <p className="font-mono text-xl font-bold text-turf-400">{Number(scoreboard.runRate || 0).toFixed(2)}</p>
          </div>
          <div className="rounded-xl bg-pitch-950/60 border border-pitch-700/80 px-4 py-2.5 min-w-[96px]">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Extras</p>
            <p className="font-mono text-xl font-bold text-slate-200">{scoreboard.extras?.total ?? 0}</p>
          </div>
          <div className="rounded-xl bg-pitch-950/60 border border-pitch-700/80 px-4 py-2.5 min-w-[96px]">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Seq #</p>
            <p className="font-mono text-xl font-bold text-slate-300">{scoreboard.lastSeq ?? 0}</p>
          </div>
        </div>
      </div>

      {/* Crease Players & Bowler */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-5">
        <div className="rounded-xl bg-pitch-950/50 border border-turf-500/30 p-3.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] uppercase tracking-wider text-turf-400 font-semibold flex items-center gap-1">
              <Zap className="h-3 w-3" /> On Strike
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              SR {Number(scoreboard.currentBatsman?.strikeRate || 0).toFixed(1)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold text-white truncate">{scoreboard.currentBatsman?.name || '—'}*</p>
            <p className="font-mono text-sm font-bold text-white whitespace-nowrap">
              {scoreboard.currentBatsman?.runs ?? 0}
              <span className="text-slate-400 font-normal"> ({scoreboard.currentBatsman?.balls ?? 0})</span>
            </p>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            4s: {scoreboard.currentBatsman?.fours ?? 0} &middot; 6s: {scoreboard.currentBatsman?.sixes ?? 0}
          </p>
        </div>

        <div className="rounded-xl bg-pitch-950/50 border border-pitch-700/70 p-3.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Non-Striker</span>
            <span className="text-[11px] font-mono text-slate-400">
              SR {Number(scoreboard.nonStriker?.strikeRate || 0).toFixed(1)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold text-slate-200 truncate">{scoreboard.nonStriker?.name || '—'}</p>
            <p className="font-mono text-sm font-bold text-slate-200 whitespace-nowrap">
              {scoreboard.nonStriker?.runs ?? 0}
              <span className="text-slate-400 font-normal"> ({scoreboard.nonStriker?.balls ?? 0})</span>
            </p>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            4s: {scoreboard.nonStriker?.fours ?? 0} &middot; 6s: {scoreboard.nonStriker?.sixes ?? 0}
          </p>
        </div>

        <div className="rounded-xl bg-pitch-950/50 border border-pitch-700/70 p-3.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] uppercase tracking-wider text-sky-400 font-semibold">Current Bowler</span>
            <span className="text-[11px] font-mono text-slate-400">
              Eco {Number(scoreboard.currentBowler?.economy || 0).toFixed(2)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold text-white truncate">{scoreboard.currentBowler?.name || '—'}</p>
            <p className="font-mono text-sm font-bold text-sky-300 whitespace-nowrap">
              {scoreboard.currentBowler?.wickets ?? 0}/{scoreboard.currentBowler?.runsConceded ?? 0}
              <span className="text-slate-400 font-normal"> ({scoreboard.currentBowler?.overs || '0.0'})</span>
            </p>
          </div>
        </div>
      </div>

      {/* Last 6 Deliveries */}
      <div className="mt-5 pt-4 border-t border-pitch-800/80 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Last 6 Deliveries</span>
        <div className="flex flex-wrap items-center gap-2" aria-label="Last six deliveries">
          {(scoreboard.lastSixDeliveries || []).length === 0 ? (
            <span className="text-xs text-slate-500">Waiting for first delivery...</span>
          ) : (
            scoreboard.lastSixDeliveries.map((chip) => (
              <span
                key={chip.seq}
                title={`Over ${chip.over}.${chip.ball}`}
                className={`h-9 min-w-[36px] px-2 rounded-full border font-mono text-xs font-bold flex items-center justify-center transition-all ${getChipStyle(
                  chip
                )}`}
              >
                {chip.label}
              </span>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
