import { useRef, useState } from 'react';
import { Bot, Loader2, Send, Sparkles, User } from 'lucide-react';
import { askMatchApi, extractApiError } from '../services/api';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'How many sixes have been hit?',
  'Who is the current bowler?',
  'What happened in the last over?',
  'How many wickets have fallen?',
];

export default function AskMatchPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [entries, setEntries] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me anything about this live match — every number is pulled strictly from stored match data.',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  const sendQuestion = async (rawQ) => {
    const q = String(rawQ || '').trim();
    if (!q || loading) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: q };
    setEntries((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);

    try {
      const data = await askMatchApi(matchId, q);
      setEntries((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          source: data.source,
        },
      ]);
    } catch (err) {
      setEntries((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          isError: true,
          text: extractApiError(err, 'Unable to reach Ask the Match right now.'),
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  return (
    <div className="card-surface flex flex-col h-[460px]">
      <div className="px-5 py-3.5 border-b border-pitch-800 flex items-center justify-between">
        <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
          <Sparkles className="h-4 w-4 text-turf-400" />
          Ask the Match AI
        </h2>
        <span className="text-[11px] text-turf-400 font-medium">Grounded Data</span>
      </div>

      {/* Suggested Questions */}
      <div className="px-4 pt-3 pb-2 flex items-center gap-2 overflow-x-auto border-b border-pitch-800/60">
        {SUGGESTED_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            disabled={loading}
            onClick={() => sendQuestion(sq)}
            className="whitespace-nowrap text-[11px] font-medium px-3 py-1.5 rounded-full bg-pitch-800 hover:bg-turf-500/15 border border-pitch-700 hover:border-turf-500/40 text-slate-300 hover:text-turf-300 transition-colors"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* Conversation */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {entries.map((item) => (
          <div
            key={item.id}
            className={`flex items-start gap-2.5 ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {item.role === 'assistant' && (
              <div className="h-7 w-7 rounded-full bg-turf-500/15 border border-turf-500/30 flex items-center justify-center text-turf-400 shrink-0 mt-0.5">
                <Bot className="h-4 w-4" />
              </div>
            )}
            <div
              className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                item.role === 'user'
                  ? 'bg-turf-500/20 border border-turf-500/35 text-white rounded-tr-sm'
                  : item.isError
                    ? 'bg-rose-500/10 border border-rose-500/25 text-rose-300 rounded-tl-sm'
                    : 'bg-pitch-800 border border-pitch-700 text-slate-100 rounded-tl-sm'
              }`}
            >
              {item.text}
            </div>
            {item.role === 'user' && (
              <div className="h-7 w-7 rounded-full bg-pitch-700 flex items-center justify-center text-slate-200 shrink-0 mt-0.5">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-400 pl-9">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-turf-400" />
            Checking stored match statistics...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(question);
        }}
        className="p-3 border-t border-pitch-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, batsmen, bowler, sixes..."
          aria-label="Ask a question about the match"
          className="flex-1 rounded-xl bg-pitch-800 border border-pitch-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-turf-500/60"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask question"
          className="h-10 w-10 rounded-xl bg-turf-500 hover:bg-turf-600 disabled:opacity-50 text-pitch-950 flex items-center justify-center transition-colors shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
