// database.js — SQLite persistence for EX280 Trainer
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Database file location
const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'ex280-trainer.db');

// Ensure data directory exists
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

// Initialize database connection
const db = new Database(DB_PATH, { verbose: console.log });

// Enable WAL mode for better concurrent access
db.pragma('journal_mode = WAL');

// Initialize schema
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS session_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      domain TEXT NOT NULL,
      question_text TEXT,
      user_answer TEXT,
      correct_answer TEXT,
      correct INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_session_results_session_id
      ON session_results(session_id);

    CREATE INDEX IF NOT EXISTS idx_session_results_domain
      ON session_results(domain);

    CREATE INDEX IF NOT EXISTS idx_sessions_created_at
      ON sessions(created_at DESC);
  `);

  console.log('✅ Database schema initialized');
}

// Initialize schema on module load
initSchema();

/**
 * Create a new quiz session and its results.
 * @param {Object} sessionData
 * @param {string} sessionData.mode - 'quiz' or 'command'
 * @param {number} sessionData.score - Number of correct answers
 * @param {number} sessionData.total - Total number of questions
 * @param {Array} sessionData.results - Array of result objects
 * @returns {number} sessionId
 */
function createSession(sessionData) {
  const { mode, score, total, results } = sessionData;

  const insert = db.transaction((mode, score, total, results) => {
    // Insert session
    const sessionResult = db.prepare(`
      INSERT INTO sessions (mode, score, total, created_at)
      VALUES (?, ?, ?, datetime('now'))
    `).run(mode, score, total);

    const sessionId = sessionResult.lastInsertRowid;

    // Insert results
    const insertResult = db.prepare(`
      INSERT INTO session_results
        (session_id, domain, question_text, user_answer, correct_answer, correct)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const result of results) {
      insertResult.run(
        sessionId,
        result.domain,
        result.questionText || null,
        result.userAnswer || null,
        result.correctAnswer || null,
        result.correct ? 1 : 0
      );
    }

    return sessionId;
  });

  return insert(mode, score, total, results);
}

/**
 * Get domain statistics (aggregated).
 * @returns {Array<{domain: string, correct: number, total: number, accuracy: number}>}
 */
function getDomainStats() {
  const rows = db.prepare(`
    SELECT
      domain,
      SUM(correct) as correct,
      COUNT(*) as total,
      ROUND(CAST(SUM(correct) AS FLOAT) / COUNT(*) * 100, 1) as accuracy
    FROM session_results
    GROUP BY domain
    ORDER BY domain
  `).all();

  return rows;
}

/**
 * Get global statistics.
 * @returns {{correct: number, total: number, accuracy: number}}
 */
function getGlobalStats() {
  const row = db.prepare(`
    SELECT
      SUM(correct) as correct,
      COUNT(*) as total,
      ROUND(CAST(SUM(correct) AS FLOAT) / COUNT(*) * 100, 1) as accuracy
    FROM session_results
  `).get();

  return row || { correct: 0, total: 0, accuracy: 0 };
}

/**
 * Get recent sessions with summary.
 * @param {number} limit - Max number of sessions to return
 * @returns {Array}
 */
function getRecentSessions(limit = 50) {
  const sessions = db.prepare(`
    SELECT
      id,
      mode,
      score,
      total,
      ROUND(CAST(score AS FLOAT) / total * 100, 1) as accuracy,
      created_at
    FROM sessions
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit);

  // For each session, get domain breakdown
  const sessionWithDomains = sessions.map(session => {
    const domainStats = db.prepare(`
      SELECT
        domain,
        SUM(correct) as correct,
        COUNT(*) as total,
        ROUND(CAST(SUM(correct) AS FLOAT) / COUNT(*) * 100, 0) as accuracy
      FROM session_results
      WHERE session_id = ?
      GROUP BY domain
    `).all(session.id);

    const domains = {};
    domainStats.forEach(stat => {
      domains[stat.domain] = {
        correct: stat.correct,
        total: stat.total,
        accuracy: stat.accuracy
      };
    });

    return {
      ...session,
      domains
    };
  });

  return sessionWithDomains;
}

/**
 * Get detailed results for a specific session.
 * @param {number} sessionId
 * @returns {Array}
 */
function getSessionResults(sessionId) {
  return db.prepare(`
    SELECT
      domain,
      question_text,
      user_answer,
      correct_answer,
      correct,
      created_at
    FROM session_results
    WHERE session_id = ?
    ORDER BY id
  `).all(sessionId);
}

/**
 * Delete all data (for reset functionality).
 */
function resetAllData() {
  db.exec(`
    DELETE FROM session_results;
    DELETE FROM sessions;
    DELETE FROM sqlite_sequence WHERE name IN ('sessions', 'session_results');
  `);
  console.log('✅ All data reset');
}

/**
 * Get database statistics (for health check).
 */
function getDbStats() {
  const sessionCount = db.prepare('SELECT COUNT(*) as count FROM sessions').get();
  const resultCount = db.prepare('SELECT COUNT(*) as count FROM session_results').get();

  return {
    sessions: sessionCount.count,
    results: resultCount.count,
    dbPath: DB_PATH,
    size: fs.statSync(DB_PATH).size
  };
}

// Export database functions
module.exports = {
  db,
  createSession,
  getDomainStats,
  getGlobalStats,
  getRecentSessions,
  getSessionResults,
  resetAllData,
  getDbStats
};
