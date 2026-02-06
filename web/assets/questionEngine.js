// questionEngine.js — Loads seed bank, selects questions, manages session state

import { pickDomains } from './scoring.js';
import { generateQuestions } from './api.js';

let seedBank = null;

/**
 * Load the seed question bank from the JSON file.
 */
export async function loadSeedBank() {
  if (seedBank) return seedBank;
  try {
    const res = await fetch('data/questions.seed.json');
    seedBank = await res.json();
    return seedBank;
  } catch (e) {
    console.error('Failed to load seed bank:', e);
    return [];
  }
}

/**
 * Select questions for a session.
 * Tries LLM generation first, falls back to seed bank.
 *
 * @param {{ count: number, mode: string, domains: string[], weaknessMode: boolean }} config
 * @returns {Promise<Array>}
 */
export async function selectQuestions(config) {
  const { count, mode, domains, weaknessMode } = config;

  // Determine domain distribution
  const domainSlots = pickDomains(count, domains, weaknessMode);

  // Try LLM generation for a portion of questions (if online)
  let llmQuestions = [];
  if (navigator.onLine) {
    try {
      const llmCount = Math.min(count, 10); // generate up to 10 via LLM
      const result = await generateQuestions({
        count: llmCount,
        mode,
        domains,
        difficulty: 'medium'
      });
      if (result.items && result.items.length > 0) {
        llmQuestions = result.items;
      }
    } catch (e) {
      console.warn('LLM generation failed, using seed bank:', e.message);
    }
  }

  // Load seed bank
  const bank = await loadSeedBank();
  const seedForMode = bank.filter(q => q.mode === mode);

  // Build final question list
  const questions = [];
  const usedIds = new Set();

  // Add LLM questions first
  for (const q of llmQuestions) {
    if (questions.length >= count) break;
    questions.push(q);
    usedIds.add(q.id);
  }

  // Fill remaining from seed bank, matching domain slots
  for (let i = questions.length; i < count; i++) {
    const targetDomain = domainSlots[i];
    const candidates = seedForMode.filter(q =>
      q.domain === targetDomain && !usedIds.has(q.id)
    );

    if (candidates.length > 0) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      questions.push(pick);
      usedIds.add(pick.id);
    } else {
      // Fallback: any unused question from seed bank
      const fallback = seedForMode.find(q => !usedIds.has(q.id));
      if (fallback) {
        questions.push(fallback);
        usedIds.add(fallback.id);
      }
    }
  }

  // Shuffle
  return questions.sort(() => Math.random() - 0.5);
}

/**
 * Locally grade a quiz question (no LLM needed for basic check).
 * @param {Object} question
 * @param {any} userAnswer
 * @returns {{ isCorrect: boolean, score: number }}
 */
export function gradeQuizLocally(question, userAnswer) {
  const { type, answer } = question;

  if (type === 'true_false') {
    const isCorrect = userAnswer === answer;
    return { isCorrect, score: isCorrect ? 1 : 0 };
  }

  if (type === 'single_choice') {
    const isCorrect = userAnswer === answer;
    return { isCorrect, score: isCorrect ? 1 : 0 };
  }

  if (type === 'multi_choice') {
    // Both must be arrays, compare sorted
    const correct = Array.isArray(answer) ? [...answer].sort() : [answer];
    const user = Array.isArray(userAnswer) ? [...userAnswer].sort() : [userAnswer];
    const isCorrect = correct.length === user.length &&
                      correct.every((v, i) => v === user[i]);
    return { isCorrect, score: isCorrect ? 1 : 0 };
  }

  return { isCorrect: false, score: 0 };
}
