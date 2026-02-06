// storage.js — Database persistence via backend API (with localStorage fallback)

import { saveSession as apiSaveSession, getStats, resetStats } from './api.js';

const STORAGE_KEY = 'ex280_trainer';
const USE_API = true; // Flag to enable/disable API (set to false for offline/localhost testing)

// ========== LocalStorage fallback (kept for offline mode) ==========

function getStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return defaultStore();
}

function defaultStore() {
  return {
    domains: {},
    sessions: []
  };
}

function saveStore(store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function recordAnswerLocal(domain, correct) {
  const store = getStore();
  if (!store.domains[domain]) {
    store.domains[domain] = { correct: 0, total: 0 };
  }
  store.domains[domain].total += 1;
  if (correct) store.domains[domain].correct += 1;
  saveStore(store);
}

function saveSessionLocal(session) {
  const store = getStore();
  store.sessions.unshift(session);
  if (store.sessions.length > 50) store.sessions.length = 50;
  saveStore(store);
}

function getDomainStatsLocal() {
  return getStore().domains;
}

function getSessionsLocal() {
  return getStore().sessions;
}

function getGlobalStatsLocal() {
  const domains = getDomainStatsLocal();
  let correct = 0, total = 0;
  for (const d of Object.values(domains)) {
    correct += d.correct;
    total += d.total;
  }
  return { correct, total };
}

function resetAllLocal() {
  localStorage.removeItem(STORAGE_KEY);
}

// ========== Public API (uses backend when available) ==========

/**
 * Record a single question result.
 * NOTE: This is now deprecated in favor of saveSession() which records all results at once.
 * @param {string} domain
 * @param {boolean} correct
 */
export function recordAnswer(domain, correct) {
  recordAnswerLocal(domain, correct);
}

/**
 * Save a completed session summary.
 * @param {{ mode: string, score: number, total: number, results: Array<{domain: string, questionText?: string, userAnswer?: string, correctAnswer?: string, correct: boolean}> }} session
 */
export async function saveSession(session) {
  if (!USE_API) {
    saveSessionLocal(session);
    return;
  }

  try {
    // Save to backend database
    await apiSaveSession(session);
    console.log('✅ Session saved to database');
  } catch (error) {
    console.error('⚠️ Failed to save to database, using localStorage fallback:', error);
    // Fallback to localStorage
    saveSessionLocal(session);
  }
}

/**
 * Get all domain stats.
 * @returns {Promise<Object<string, {correct: number, total: number, accuracy: number}>>}
 */
export async function getDomainStats() {
  if (!USE_API) {
    return getDomainStatsLocal();
  }

  try {
    const data = await getStats();
    // Convert array to object for backward compatibility
    const domainsObj = {};
    data.domains.forEach(d => {
      domainsObj[d.domain] = {
        correct: d.correct,
        total: d.total,
        accuracy: d.accuracy
      };
    });
    return domainsObj;
  } catch (error) {
    console.error('⚠️ Failed to fetch domain stats from database, using localStorage fallback:', error);
    return getDomainStatsLocal();
  }
}

/**
 * Get recent sessions.
 * @returns {Promise<Array>}
 */
export async function getSessions() {
  if (!USE_API) {
    return getSessionsLocal();
  }

  try {
    const data = await getStats();
    return data.sessions;
  } catch (error) {
    console.error('⚠️ Failed to fetch sessions from database, using localStorage fallback:', error);
    return getSessionsLocal();
  }
}

/**
 * Get global totals.
 * @returns {Promise<{ correct: number, total: number, accuracy?: number }>}
 */
export async function getGlobalStats() {
  if (!USE_API) {
    return getGlobalStatsLocal();
  }

  try {
    const data = await getStats();
    return data.global;
  } catch (error) {
    console.error('⚠️ Failed to fetch global stats from database, using localStorage fallback:', error);
    return getGlobalStatsLocal();
  }
}

/**
 * Get accuracy for a domain (0-1, or null if no data).
 * @param {string} domain
 * @returns {Promise<number|null>}
 */
export async function getDomainAccuracy(domain) {
  const stats = await getDomainStats();
  const d = stats[domain];
  if (!d || d.total === 0) return null;
  return d.correct / d.total;
}

/**
 * Reset all stored data.
 */
export async function resetAll() {
  if (!USE_API) {
    resetAllLocal();
    return;
  }

  try {
    await resetStats();
    console.log('✅ Database stats reset');
  } catch (error) {
    console.error('⚠️ Failed to reset database, using localStorage fallback:', error);
    resetAllLocal();
  }
}
