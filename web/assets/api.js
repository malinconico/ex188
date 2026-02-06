// api.js — Backend API wrapper (never calls OpenAI directly)

// Auto-detect API base: use current host if not localhost, otherwise default to localhost:8787
const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:8787'
  : `http://${window.location.hostname}:8787`;

/**
 * Check if the backend is reachable.
 */
export async function healthCheck() {
  try {
    const res = await fetch(`${API_BASE}/api/health`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Generate questions via backend LLM proxy.
 * @param {{ count: number, mode: string, domains?: string[], difficulty?: string }} params
 * @returns {Promise<{items: Array}>}
 */
export async function generateQuestions(params) {
  const res = await fetch(`${API_BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Grade an answer via backend LLM proxy.
 * @param {{ mode: string, question: Object, userAnswer: any }} params
 * @returns {Promise<{isCorrect: boolean, score: number, idealAnswer: any, explanation: string, acceptedVariants?: string[]}>}
 */
export async function gradeAnswer(params) {
  const res = await fetch(`${API_BASE}/api/grade`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Save a completed quiz session to the database.
 * @param {{ mode: string, score: number, total: number, results: Array }} sessionData
 * @returns {Promise<{success: boolean, sessionId: number}>}
 */
export async function saveSession(sessionData) {
  const res = await fetch(`${API_BASE}/api/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(sessionData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Get all statistics (global + domains + sessions).
 * @returns {Promise<{global: Object, domains: Array, sessions: Array}>}
 */
export async function getStats() {
  const res = await fetch(`${API_BASE}/api/stats`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Get domain statistics.
 * @returns {Promise<{domains: Array}>}
 */
export async function getDomainStats() {
  const res = await fetch(`${API_BASE}/api/stats/domains`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Get global statistics.
 * @returns {Promise<{correct: number, total: number, accuracy: number}>}
 */
export async function getGlobalStats() {
  const res = await fetch(`${API_BASE}/api/stats/global`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Reset all statistics.
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function resetStats() {
  const res = await fetch(`${API_BASE}/api/stats/reset`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Erreur serveur' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}
