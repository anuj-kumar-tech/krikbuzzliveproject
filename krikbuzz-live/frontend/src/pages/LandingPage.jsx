import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  MessageSquare,
  Radio,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { fetchMatchesApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

const features = [
  {
    icon: Radio,
    title: 'Real-Time Scoreboard',
    description: 'Sequence-numbered deliveries streamed over WebSockets with atomic replay-to-live reconnection.',
  },
  {
    icon: Trophy,
    title: 'Over Predictions',
    description: 'Predict upcoming over run buckets before lock-off and climb the live leaderboard.',
  },
  {
    icon: MessageSquare,
    title: 'Moderated Fan Chat',
    description: 'Server-rate-limited match chat guarded by AI moderation returning HTTP 422 on abuse.',
  },
  {
    icon: Sparkles,
    title: 'Grounded AI Assistant',
    description: 'Asynchronous ball commentary and Ask the Match answers built strictly from stored data.',
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [liveMatch, setLiveMatch] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadPreview = () => {
      fetchMatchesApi()
        .then((data) => {
          if (active && data?.matches?.length > 0) {
            setLiveMatch(data.matches[0]);
          }
        })
        .catch(() => {
          // Leave preview empty when backend is unreachable
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    loadPreview();
    const timer = setInterval(loadPreview, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-turf-500/10 border border-turf-500/25 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-turf-400">
            <span className="live-dot" />
            Live Cricket Match Centre with AI
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]">
            Every Ball. Every Stat. <span className="text-turf-400">Zero Lag.</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-2xl">
            Follow live ball-by-ball cricket scores over WebSockets, lock in next-over predictions
            before the first ball, chat safely with fans, and ask our grounded AI assistant anything
            about the match.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-turf-500 hover:bg-turf-600 text-pitch-950 font-semibold text-sm px-6 py-3 transition-colors"
              >
                Open Live Match Centre
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-turf-500 hover:bg-turf-600 text-pitch-950 font-semibold text-sm px-6 py-3 transition-colors"
                >
                  Create Fan Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-pitch-800 hover:bg-pitch-700 border border-pitch-700 text-white font-semibold text-sm px-6 py-3 transition-colors"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Live Match Preview Card (strictly real backend data) */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-turf-500/25 bg-gradient-to-br from-pitch-900 to-[#0d1c17] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-turf-400">
                <Activity className="h-4 w-4" /> Live Match Preview
              </span>
              {liveMatch && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase text-turf-300 bg-turf-500/15 border border-turf-500/30 px-2.5 py-0.5 rounded-full">
                  <span className="h-1.5 w-1.5 rounded-full bg-turf-400 animate-pulse" />
                  {liveMatch.status}
                </span>
              )}
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-4 w-40 bg-pitch-800 rounded" />
                <div className="h-10 w-36 bg-pitch-800 rounded" />
                <div className="h-12 bg-pitch-800 rounded-xl" />
              </div>
            ) : liveMatch ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-slate-400">{liveMatch.title}</p>
                  <p className="text-sm font-semibold text-turf-400 mt-1">
                    {liveMatch.battingTeam} <span className="text-slate-500">vs {liveMatch.bowlingTeam}</span>
                  </p>
                </div>

                <div className="flex items-baseline justify-between gap-4 border-y border-pitch-800 py-4">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-4xl font-extrabold text-white">
                      {liveMatch.score}/{liveMatch.wickets}
                    </span>
                    <span className="font-mono text-lg text-slate-400">({liveMatch.overs})</span>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-slate-400">Run Rate</p>
                    <p className="font-mono text-lg font-bold text-turf-400">
                      {Number(liveMatch.runRate || 0).toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>
                    {liveMatch.currentBatsman?.name}*{' '}
                    <span className="font-mono text-white">
                      {liveMatch.currentBatsman?.runs}({liveMatch.currentBatsman?.balls})
                    </span>
                  </span>
                  <span>
                    {liveMatch.currentBowler?.name}{' '}
                    <span className="font-mono text-sky-300">
                      {liveMatch.currentBowler?.wickets}/{liveMatch.currentBowler?.runsConceded}
                    </span>
                  </span>
                </div>

                <Link
                  to={isAuthenticated ? '/dashboard' : '/login'}
                  className="block w-full text-center rounded-xl bg-turf-500/15 hover:bg-turf-500/25 border border-turf-500/35 text-turf-300 font-semibold text-sm py-2.5 transition-colors"
                >
                  Watch Ball-by-Ball &amp; Predict
                </Link>
              </div>
            ) : (
              <p className="text-sm text-slate-400 py-6 text-center">
                Start the backend server and MongoDB to stream the live demo match.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {features.map(({ icon: Icon, title, description }) => (
          <article
            key={title}
            className="card-surface p-5 hover:border-turf-500/40 transition-colors flex flex-col gap-3"
          >
            <div className="h-10 w-10 rounded-xl bg-turf-500/10 border border-turf-500/25 flex items-center justify-center text-turf-400">
              <Icon className="h-5 w-5" />
            </div>
            <h2 className="font-semibold text-white">{title}</h2>
            <p className="text-sm text-slate-400 leading-relaxed">{description}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
