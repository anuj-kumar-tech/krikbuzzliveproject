import axios from 'axios';

const TOKEN_STORAGE_KEY = 'krikbuzz_auth_token';

const baseURL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const getStoredToken = () => {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const setStoredToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g., restricted private mode)
  }
};

export const clearStoredToken = () => setStoredToken(null);

let onUnauthorizedCallback = null;
export const registerUnauthorizedHandler = (cb) => {
  onUnauthorizedCallback = cb;
};

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/signup');

    if (status === 401 && !isAuthAttempt && onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
    return Promise.reject(error);
  }
);

export const extractApiError = (error, fallback = 'Something went wrong. Please try again.') => {
  return error?.response?.data?.error || error?.message || fallback;
};

// Health
export const fetchHealth = async () => {
  const { data } = await api.get('/health/details');
  return data;
};

// Auth (M1)
export const signupApi = async ({ name, email, password }) => {
  const { data } = await api.post('/auth/signup', { name, email, password });
  return data;
};

export const loginApi = async ({ email, password }) => {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
};

export const fetchMeApi = async () => {
  const { data } = await api.get('/auth/me');
  return data;
};

// Matches & Balls (M2 / M3)
export const fetchMatchesApi = async () => {
  const { data } = await api.get('/matches');
  return data;
};

export const fetchMatchApi = async (matchId = 'demo') => {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}`);
  return data;
};

export const fetchBallsApi = async (matchId = 'demo', since = null, limit = 50) => {
  const params = { limit };
  if (since !== null && since !== undefined) params.since = since;
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/balls`, { params });
  return data;
};

export const fetchMatchStatsApi = async (matchId = 'demo') => {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/stats`);
  return data;
};

// Admin Simulation
export const simulateBallApi = async (matchId = 'demo', override = {}) => {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/simulate`, override);
  return data;
};

// Predictions & Leaderboard (M4)
export const submitPredictionApi = async (matchId, { innings, over, bucket }) => {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/predictions`, {
    innings,
    over,
    bucket,
  });
  return data;
};

export const fetchMyPredictionsApi = async (matchId = 'demo') => {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/predictions/me`);
  return data;
};

export const fetchLeaderboardApi = async (matchId = 'demo') => {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/leaderboard`);
  return data;
};

// Fan Chat (M5)
export const fetchChatHistoryApi = async (matchId = 'demo', { limit = 50, before = null } = {}) => {
  const params = { limit };
  if (before) params.before = before;
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/chat`, { params });
  return data;
};

export const postChatMessageApi = async (matchId, text) => {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/chat`, { text });
  return data;
};

// Ask the Match AI (M6-B)
export const askMatchApi = async (matchId, question) => {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/ask`, { question });
  return data;
};

export default api;
