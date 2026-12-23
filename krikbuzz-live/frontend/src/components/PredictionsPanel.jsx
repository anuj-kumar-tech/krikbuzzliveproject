import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Lock, Target } from 'lucide-react';
import { extractApiError, fetchMyPredictionsApi, submitPredictionApi } from '../services/api';

const BUCKETS = [
  { id: '0-5', label: '0–5 runs', hint: 'Tight over' },
  { id: '6-10', label: '6–10 runs', hint: 'Balanced over' },
  { id: '11+', label: '11+ runs', hint: 'Big over' },
];

export default function PredictionsPanel({ matchId = 'demo', scoreboard, onPredicted }) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const innings = scoreboard?.innings ?? 1;
  const targetOver = scoreboard?.nextPredictableOver ?? ((scoreboard?.currentOver ?? 0) + 1);
  const maxOvers = scoreboard?.maxOvers ?? 20;
  const overOutOfRange = targetOver >= maxOvers;

  const existingForTarget = predictions.find(
    (p) => p.innings === innings && p.over === targetOver
  );

  const loadMyPredictions = async () => {
    try {
      const data = await fetchMyPredictionsApi(matchId);
      setPredictions(data.predictions || []);
    } catch {
      // Ignore silent fetch errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyPredictions();
    // Refresh periodically when overs advance so scored points update cleanly
  }, [matchId, scoreboard?.currentOver, scoreboard?.innings]);

  const handleSubmit = async () => {
    if (overOutOfRange || existingForTarget) return;
    setFeedback({ type: '', text: '' });
    setSubmitting(true);

    try {
      await submitPredictionApi(matchId, {
        innings,
        over: targetOver,
        bucket: selectedBucket,
      });
      setFeedback({
        type: 'success',
        text: `Locked in "${selectedBucket}" for Innings ${innings}, Over ${targetOver + 1}!`,
      });
      await loadMyPredictions();
      if (onPredicted) onPredicted();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiError(err, 'Could not submit prediction.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card-surface p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
            <Target className="h-4 w-4 text-turf-400" />
            Next-Over Prediction
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Correct: <span className="text-turf-400 font-semibold">10 pts</span> &middot; Adjacent:{' '}
            <span className="text-amber-300 font-semibold">3 pts</span> &middot; Miss: 0 pts
          </p>
        </div>
        <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full bg-pitch-800 border border-pitch-700 text-slate-200">
          Inn {innings} &middot; Over {targetOver + 1}
        </span>
      </div>

      {overOutOfRange ? (
        <div className="rounded-xl bg-pitch-800/70 border border-pitch-700 p-4 text-sm text-slate-300 flex items-center gap-2">
          <Lock className="h-4 w-4 text-amber-400" />
          All overs in this innings are underway or completed.
        </div>
      ) : existingForTarget ? (
        <div className="rounded-xl bg-turf-500/10 border border-turf-500/30 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-turf-200">
            <CheckCircle2 className="h-5 w-5 text-turf-400 shrink-0" />
            <div>
              <p className="font-semibold">Prediction Locked</p>
              <p className="text-xs text-turf-300/80">
                You picked <span className="font-mono font-bold">{existingForTarget.bucket}</span> for Over{' '}
                {targetOver + 1}. Points calculate automatically once the over completes.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono uppercase px-2.5 py-1 rounded-full bg-turf-500/20 text-turf-300">
            {existingForTarget.status}
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Select run bucket">
            {BUCKETS.map((bucket) => {
              const active = selectedBucket === bucket.id;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedBucket(bucket.id)}
                  className={`rounded-xl p-3 border text-center transition-all focus:outline-none focus:ring-2 focus:ring-turf-500/60 ${
                    active
                      ? 'bg-turf-500/15 border-turf-400 text-white shadow-sm shadow-turf-500/20'
                      : 'bg-pitch-800/70 border-pitch-700 text-slate-300 hover:border-pitch-600'
                  }`}
                >
                  <p className="font-mono font-bold text-sm sm:text-base">{bucket.label}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{bucket.hint}</p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-turf-500 hover:bg-turf-600 disabled:opacity-60 text-pitch-950 font-semibold text-sm px-4 py-2.5 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Locking prediction...
              </>
            ) : (
              `Predict ${selectedBucket} for Over ${targetOver + 1}`
            )}
          </button>
        </div>
      )}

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

      {/* Prediction History */}
      <div className="pt-3 border-t border-pitch-800 space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Your Predictions</h3>
        {loading ? (
          <div className="h-16 rounded-xl bg-pitch-800 animate-pulse" />
        ) : predictions.length === 0 ? (
          <p className="text-xs text-slate-500">No predictions submitted for this match yet.</p>
        ) : (
          <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
            {predictions.map((p) => (
              <div
                key={p._id}
                className="flex items-center justify-between gap-2 rounded-xl bg-pitch-800/60 border border-pitch-700/70 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-semibold text-slate-300">
                    I{p.innings} O{p.over + 1}
                  </span>
                  <span className="font-mono px-2 py-0.5 rounded bg-pitch-900 text-slate-200 border border-pitch-700">
                    {p.bucket}
                  </span>
                  {p.status === 'scored' && (
                    <span className="text-slate-400 truncate">
                      Actual: {p.actualRuns} ({p.actualBucket})
                    </span>
                  )}
                </div>
                {p.status === 'scored' ? (
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded-full ${
                      p.points === 10
                        ? 'bg-turf-500/20 text-turf-300'
                        : p.points === 3
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-pitch-900 text-slate-400'
                    }`}
                  >
                    +{p.points} pts
                  </span>
                ) : (
                  <span className="text-slate-400 uppercase text-[10px] font-semibold">Pending</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
