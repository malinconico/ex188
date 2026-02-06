// scoring.js — Domain scoring, weakness detection, and session tracking

import { getDomainStats, getDomainAccuracy } from './storage.js';

export const ALL_DOMAINS = [
  'projects-and-access',
  'rbac-and-security',
  'workloads-and-deployments',
  'builds-and-images',
  'networking-and-routes',
  'storage',
  'operators',
  'troubleshooting',
  'templates-and-kustomize',
  'observability-logs-metrics'
];

export const DOMAIN_LABELS = {
  'projects-and-access': 'Projets & Accès',
  'rbac-and-security': 'RBAC & Sécurité',
  'workloads-and-deployments': 'Workloads & Déploiements',
  'builds-and-images': 'Builds & Images',
  'networking-and-routes': 'Réseau & Routes',
  'storage': 'Stockage',
  'operators': 'Opérateurs',
  'troubleshooting': 'Dépannage',
  'templates-and-kustomize': 'Templates & Kustomize',
  'observability-logs-metrics': 'Observabilité'
};

/**
 * Get domains sorted by weakness (lowest accuracy first).
 * Domains with no data are considered weakest.
 * @param {string[]} allowedDomains — subset to consider
 * @returns {string[]}
 */
export function getWeakestDomains(allowedDomains = ALL_DOMAINS) {
  return [...allowedDomains].sort((a, b) => {
    const accA = getDomainAccuracy(a);
    const accB = getDomainAccuracy(b);
    // null (no data) is considered weakest → sort first
    if (accA === null && accB === null) return Math.random() - 0.5;
    if (accA === null) return -1;
    if (accB === null) return 1;
    if (accA === accB) return Math.random() - 0.5;
    return accA - accB;
  });
}

/**
 * Pick domains for a set of N questions, weighted toward weaknesses.
 * @param {number} count
 * @param {string[]} allowedDomains
 * @param {boolean} weaknessMode
 * @returns {string[]} array of domain strings, length = count
 */
export function pickDomains(count, allowedDomains = ALL_DOMAINS, weaknessMode = true) {
  if (!weaknessMode) {
    // Even distribution with random fill
    const result = [];
    while (result.length < count) {
      const shuffled = [...allowedDomains].sort(() => Math.random() - 0.5);
      result.push(...shuffled);
    }
    return result.slice(0, count);
  }

  // Weakness mode: heavily weight the weakest domains
  const sorted = getWeakestDomains(allowedDomains);
  const result = [];

  // Give 60% of questions to the weakest third, 30% to middle, 10% to strongest
  const third = Math.max(1, Math.floor(sorted.length / 3));
  const weak = sorted.slice(0, third);
  const mid = sorted.slice(third, third * 2);
  const strong = sorted.slice(third * 2);

  const distribution = [
    { pool: weak, share: 0.6 },
    { pool: mid.length ? mid : weak, share: 0.3 },
    { pool: strong.length ? strong : mid.length ? mid : weak, share: 0.1 }
  ];

  for (const { pool, share } of distribution) {
    const n = Math.round(count * share);
    for (let i = 0; i < n && result.length < count; i++) {
      result.push(pool[Math.floor(Math.random() * pool.length)]);
    }
  }

  // Fill remaining
  while (result.length < count) {
    result.push(sorted[Math.floor(Math.random() * sorted.length)]);
  }

  // Shuffle to avoid obvious pattern
  return result.sort(() => Math.random() - 0.5);
}

/**
 * Build a per-domain summary from session results.
 * @param {Array<{domain: string, correct: boolean}>} results
 * @returns {Object<string, {correct: number, total: number, accuracy: number}>}
 */
export function sessionSummary(results) {
  const summary = {};
  for (const r of results) {
    if (!summary[r.domain]) summary[r.domain] = { correct: 0, total: 0 };
    summary[r.domain].total += 1;
    if (r.correct) summary[r.domain].correct += 1;
  }
  for (const d of Object.values(summary)) {
    d.accuracy = d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0;
  }
  return summary;
}
