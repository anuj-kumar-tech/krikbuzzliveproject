const { env } = require('../config/env');

/**
 * Lightweight, zero-dependency AI provider wrapper supporting Google Gemini and Groq APIs.
 * Never exposes API keys to the frontend and always fails safely with a timeout.
 */
const isAiConfigured = () => {
  if (env.isTest) return false;
  if (env.ai.provider === 'gemini') return Boolean(env.ai.geminiApiKey);
  if (env.ai.provider === 'groq') return Boolean(env.ai.groqApiKey);
  return false;
};

const callGemini = async ({ systemPrompt, userPrompt, maxTokens = 160, temperature = 0.3, timeoutMs = 6000 }) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.ai.geminiModel
  )}:generateContent?key=${encodeURIComponent(env.ai.geminiApiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini API returned empty content');
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
};

const callGroq = async ({ systemPrompt, userPrompt, maxTokens = 160, temperature = 0.3, timeoutMs = 6000 }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: userPrompt });

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.groqApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.ai.groqModel,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
    });

    if (!response.ok) {
      throw new Error(`Groq API HTTP ${response.status}`);
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Groq API returned empty content');
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
};

const generateText = async (options) => {
  if (!isAiConfigured()) {
    return null;
  }
  if (env.ai.provider === 'gemini') {
    return callGemini(options);
  }
  if (env.ai.provider === 'groq') {
    return callGroq(options);
  }
  return null;
};

module.exports = {
  isAiConfigured,
  generateText,
};
