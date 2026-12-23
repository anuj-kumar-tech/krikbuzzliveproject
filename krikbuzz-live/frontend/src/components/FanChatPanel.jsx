import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { extractApiError, postChatMessageApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function FanChatPanel({ matchId = 'demo', messages }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState({ message: '', code: '' });
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages?.length]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError({ message: 'Please enter a message before sending.', code: 'EMPTY' });
      return;
    }

    setError({ message: '', code: '' });
    setSending(true);
    try {
      await postChatMessageApi(matchId, trimmed);
      setText('');
    } catch (err) {
      const code = err?.response?.data?.code || '';
      setError({
        message: extractApiError(err, 'Failed to send message.'),
        code,
      });
    } finally {
      setSending(false);
    }
  };

  const formatTime = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="card-surface flex flex-col h-[460px]">
      <div className="px-5 py-3.5 border-b border-pitch-800 flex items-center justify-between">
        <h2 className="font-semibold text-white flex items-center gap-2 text-sm">
          <MessageSquare className="h-4 w-4 text-turf-400" />
          Live Fan Chat
        </h2>
        <span className="text-[11px] text-slate-400">AI Moderated &middot; 5 msg / 10s</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {(messages || []).length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
            <MessageSquare className="h-8 w-8 text-pitch-600 mb-2" />
            <p className="text-sm font-medium text-slate-300">Start the banter!</p>
            <p className="text-xs text-slate-500 mt-1">Chat live with other fans watching this match.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = user?._id === msg.userId;
            return (
              <div
                key={msg._id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-0.5 px-1">
                  <span className="font-semibold text-slate-300">{isMine ? 'You' : msg.userName}</span>
                  <span>{formatTime(msg.timestamp)}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-snug break-words ${
                    isMine
                      ? 'bg-turf-500/20 border border-turf-500/35 text-emerald-50 rounded-tr-sm'
                      : 'bg-pitch-800 border border-pitch-700 text-slate-100 rounded-tl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-pitch-800 space-y-2">
        {error.message && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-300"
          >
            {error.code === 'MODERATION_REJECTED' ? (
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{error.message}</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder="Share your reaction..."
            aria-label="Chat message"
            className="flex-1 rounded-xl bg-pitch-800 border border-pitch-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-turf-500/60"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send chat message"
            className="h-10 w-10 rounded-xl bg-turf-500 hover:bg-turf-600 disabled:opacity-60 text-pitch-950 flex items-center justify-center transition-colors shrink-0"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      </form>
    </div>
  );
}
