import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { fetchBallsApi, fetchChatHistoryApi, fetchLeaderboardApi, fetchMatchApi } from '../services/api';

const resolveWsOrigin = () => {
  const configured = import.meta.env.VITE_WS_URL || import.meta.env.VITE_API_URL || window.location.origin;
  const url = new URL(configured, window.location.origin);

  if (url.protocol === 'wss:') url.protocol = 'https:';
  if (url.protocol === 'ws:') url.protocol = 'http:';

  return url.origin;
};

/**
 * Real-time match WebSocket hook with sequence-based replay and client-side deduplication.
 * Connects to /ws?matchId=<id>&since=<lastSeq> and updates UI without refreshing.
 */
export function useMatchSocket(matchId = 'demo') {
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const seenMsgIdsRef = useRef(new Set());

  useEffect(() => {
    let active = true;
    lastSeqRef.current = 0;
    seenSeqsRef.current = new Set();
    seenMsgIdsRef.current = new Set();
    setBalls([]);
    setChatMessages([]);
    setLeaderboard([]);
    setInitialLoading(true);
    setError('');
    setConnectionStatus('connecting');

    const appendBallDedup = (ball) => {
      if (!ball || typeof ball.seq !== 'number') return;
      if (seenSeqsRef.current.has(ball.seq)) return;
      seenSeqsRef.current.add(ball.seq);
      if (ball.seq > lastSeqRef.current) {
        lastSeqRef.current = ball.seq;
      }
      setBalls((prev) => {
        const next = [...prev, ball];
        next.sort((a, b) => a.seq - b.seq);
        return next.slice(-120);
      });
    };

    const appendChatDedup = (msg) => {
      if (!msg || !msg._id) return;
      if (seenMsgIdsRef.current.has(msg._id)) return;
      seenMsgIdsRef.current.add(msg._id);
      setChatMessages((prev) => [...prev, msg].slice(-150));
    };

    // Hydrate initial state via REST in parallel, then connect socket from lastSeq
    let socket = null;

    Promise.all([
      fetchMatchApi(matchId),
      fetchBallsApi(matchId, null, 60),
      fetchChatHistoryApi(matchId, { limit: 50 }),
      fetchLeaderboardApi(matchId),
    ])
      .then(([matchData, ballsData, chatData, lbData]) => {
        if (!active) return;

        setScoreboard(matchData.match);
        (ballsData.balls || []).forEach(appendBallDedup);
        (chatData.messages || []).forEach(appendChatDedup);
        setLeaderboard(lbData.leaderboard || []);

        const origin = resolveWsOrigin();
        socket = io(origin, {
          path: '/ws',
          query: {
            matchId,
            since: lastSeqRef.current,
          },
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
        });

        socket.on('connect', () => {
          if (!active) return;
          setConnectionStatus('connected');
          // Keep handshake query fresh for automatic reconnects
          if (socket.io?.opts?.query) {
            socket.io.opts.query.since = lastSeqRef.current;
          }
        });

        socket.io.on('reconnect_attempt', () => {
          if (!active) return;
          setConnectionStatus('reconnecting');
          if (socket.io?.opts?.query) {
            socket.io.opts.query.since = lastSeqRef.current;
          }
        });

        socket.on('reconnect', () => {
          if (!active) return;
          setConnectionStatus('connected');
          socket.emit('sync', { since: lastSeqRef.current });
        });

        socket.on('disconnect', () => {
          if (!active) return;
          setConnectionStatus('reconnecting');
        });

        socket.on('connect_error', () => {
          if (!active) return;
          setConnectionStatus('disconnected');
        });

        socket.on('ball', (ball) => {
          if (!active) return;
          appendBallDedup(ball);
          if (socket.io?.opts?.query) {
            socket.io.opts.query.since = lastSeqRef.current;
          }
        });

        socket.on('scoreboard', (nextBoard) => {
          if (!active) return;
          setScoreboard(nextBoard);
        });

        socket.on('ball:commentary', (update) => {
          if (!active) return;
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === update.seq
                ? {
                    ...b,
                    commentary: update.commentary || update.aiCommentary || b.commentary,
                    aiCommentary: update.aiCommentary || b.aiCommentary,
                  }
                : b
            )
          );
        });

        socket.on('chat:message', (msg) => {
          if (!active) return;
          appendChatDedup(msg);
        });

        socket.on('leaderboard:update', (payload) => {
          if (!active) return;
          if (Array.isArray(payload?.leaderboard)) {
            setLeaderboard(payload.leaderboard);
          }
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.response?.data?.error || err.message || 'Failed to load live match data');
        setConnectionStatus('disconnected');
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });

    return () => {
      active = false;
      if (socket) {
        socket.removeAllListeners();
        socket.disconnect();
      }
    };
  }, [matchId]);

  const refreshLeaderboard = async () => {
    try {
      const data = await fetchLeaderboardApi(matchId);
      setLeaderboard(data.leaderboard || []);
    } catch {
      // Ignore transient refresh errors
    }
  };

  return {
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    connectionStatus,
    initialLoading,
    error,
    lastSeq: lastSeqRef.current,
    refreshLeaderboard,
  };
}
