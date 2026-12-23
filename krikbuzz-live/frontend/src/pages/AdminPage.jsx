import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { extractApiError, fetchMatchStatsApi, simulateBallApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

const QUICK_SCENARIOS = [
  { label: 'Random Ball', payload: {} },
  { label: 'Dot (0)', payload: { batsmanRuns: 0, extrasType: 'none', isWicket: false } },
  { label: 'Single (1)', payload: { batsmanRuns: 1, extrasType: 'none', isWicket: false } },
  { label: 'Four (4)', payload: { batsmanRuns: 4, extrasType: 'none', isWicket: false } },
  { label: 'Six (6)', payload: { batsmanRuns: 6, extrasType: 'none', isWicket: false } },
  { label: 'Wide (+1)', payload: { batsmanRuns: 0, extrasType: 'wide', extras: 1, isWicket: false } },
  { label: 'No-Ball (+1)', payload: { batsmanRuns: 1, extrasType: 'no_ball', extras: 1, isWicket: false } },
  { label: 'Wicket!', payload: { batsmanRuns: 0, extrasType: 'none', isWicket: true, wicketType: 'caught' } },
];

export default function AdminPage() {
  const { user } = useAuth();
  const matchId = 'demo';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadStats = async () => {
    try {
      const res = await fetchMatchStatsApi(matchId);
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Failed to load match statistics.') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
    const timer = setInterval(loadStats, 4000);
    return () => clearInterval(timer);
  }, []);

  const handleSimulate = async (label, payload) => {
    setFeedback({ type: '', text: '' });
    setTriggering(true);
    try {
      const res = await simulateBallApi(matchId, payload);
      setFeedback({
        type: 'success',
        text: `Triggered "${label}" → Seq #${res.ball.seq} (${res.ball.over}.${res.ball.ball}): ${res.ball.runs} run(s)${
          res.ball.isWicket ? ' • WICKET' : ''
        }`,
      });
      await loadStats();
    } catch (err) {
      setFeedback({ type: 'error', text: extractApiError(err, 'Failed to trigger delivery.') });
    } finally {
      setTriggering(false);
    }
  };

  const stats = data?.stats;
  const simulator = data?.simulator;
  const sockets = data?.sockets;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="card-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-amber-500/30">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Admin Match Controls</h1>
            <p className="text-sm text-slate-400">
              Authenticated as <span className="text-amber-300 font-medium">{user?.email}</span> (admin)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadStats}
          className="inline-flex items-center gap-2 rounded-xl bg-pitch-800 hover:bg-pitch-700 border border-pitch-700 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Stats
        </button>
      </div>

      {/* Status KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-turf-400" /> Auto Simulator
          </p>
          <p className={`font-mono text-lg font-bold ${simulator?.running ? 'text-turf-400' : 'text-amber-400'}`}>
            {simulator?.running ? `RUNNING (${simulator.intervalMs}ms)` : 'STOPPED'}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-sky-400" /> Live Sockets
          </p>
          <p className="font-mono text-lg font-bold text-white">{sockets?.totalClients ?? 0}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400 mb-1">Current Score</p>
          <p className="font-mono text-lg font-bold text-white">
            {stats ? `${stats.score}/${stats.wickets} (${stats.overs})` : '—'}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400 mb-1">Balls Recorded</p>
          <p className="font-mono text-lg font-bold text-turf-400">{stats?.totalBallsRecorded ?? 0}</p>
        </div>
      </div>

      {/* Manual Trigger Panel */}
      <div className="card-surface p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Play className="h-4 w-4 text-turf-400" /> Manual Ball Simulation
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Calls admin-only <code className="font-mono">POST /api/matches/demo/simulate</code>. Protected by a
            per-match mutex so sequence numbers never collide with the background simulator.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {QUICK_SCENARIOS.map((sc) => (
            <button
              key={sc.label}
              type="button"
              disabled={triggering}
              onClick={() => handleSimulate(sc.label, sc.payload)}
              className="rounded-xl bg-pitch-800 hover:bg-turf-500/15 border border-pitch-700 hover:border-turf-500/40 text-sm font-semibold text-slate-200 hover:text-turf-300 px-3 py-2.5 transition-colors disabled:opacity-50"
            >
              {triggering ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : sc.label}
            </button>
          ))}
        </div>

        {feedback.text && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-xl p-3 text-xs border ${
              feedback.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                : 'bg-turf-500/10 border-turf-500/25 text-turf-300'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Match Stats Breakdown */}
      {!loading && stats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card-surface p-5 space-y-3">
            <h3 className="font-semibold text-white text-sm">Batting Figures ({stats.battingTeam})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-pitch-800">
                  <tr>
                    <th className="py-2">Batter</th>
                    <th className="py-2 text-right">R</th>
                    <th className="py-2 text-right">B</th>
                    <th className="py-2 text-right">4s</th>
                    <th className="py-2 text-right">6s</th>
                    <th className="py-2 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pitch-800/60">
                  {stats.batsmen.map((b) => (
                    <tr key={b.name} className="text-slate-200">
                      <td className="py-2 font-medium">
                        {b.name} {b.isOut ? <span className="text-slate-500">({b.dismissal})</span> : '*'}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold">{b.runs}</td>
                      <td className="py-2 text-right font-mono text-slate-400">{b.balls}</td>
                      <td className="py-2 text-right font-mono text-slate-400">{b.fours}</td>
                      <td className="py-2 text-right font-mono text-slate-400">{b.sixes}</td>
                      <td className="py-2 text-right font-mono text-turf-400">{b.strikeRate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <h3 className="font-semibold text-white text-sm">Bowling Figures ({stats.bowlingTeam})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-pitch-800">
                  <tr>
                    <th className="py-2">Bowler</th>
                    <th className="py-2 text-right">O</th>
                    <th className="py-2 text-right">R</th>
                    <th className="py-2 text-right">W</th>
                    <th className="py-2 text-right">Eco</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pitch-800/60">
                  {stats.bowlers.map((bw) => (
                    <tr key={bw.name} className="text-slate-200">
                      <td className="py-2 font-medium">{bw.name}</td>
                      <td className="py-2 text-right font-mono text-slate-400">{bw.overs}</td>
                      <td className="py-2 text-right font-mono text-slate-300">{bw.runsConceded}</td>
                      <td className="py-2 text-right font-mono font-semibold text-sky-300">{bw.wickets}</td>
                      <td className="py-2 text-right font-mono text-turf-400">{bw.economy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
