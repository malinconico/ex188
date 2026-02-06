// stats.js — API route for retrieving statistics
const express = require('express');
const router = express.Router();
const {
  getDomainStats,
  getGlobalStats,
  getRecentSessions,
  getSessionResults,
  resetAllData,
  getDbStats
} = require('../lib/database');

/**
 * GET /api/stats
 * Get all statistics (global + domains + recent sessions).
 */
router.get('/', (req, res, next) => {
  try {
    const global = getGlobalStats();
    const domains = getDomainStats();
    const sessions = getRecentSessions(50);

    res.json({
      global,
      domains,
      sessions
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    next(error);
  }
});

/**
 * GET /api/stats/domains
 * Get domain statistics only.
 */
router.get('/domains', (req, res, next) => {
  try {
    const domains = getDomainStats();
    res.json({ domains });
  } catch (error) {
    console.error('Error fetching domain stats:', error);
    next(error);
  }
});

/**
 * GET /api/stats/global
 * Get global statistics only.
 */
router.get('/global', (req, res, next) => {
  try {
    const global = getGlobalStats();
    res.json(global);
  } catch (error) {
    console.error('Error fetching global stats:', error);
    next(error);
  }
});

/**
 * GET /api/stats/sessions
 * Get recent sessions list.
 */
router.get('/sessions', (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const sessions = getRecentSessions(limit);
    res.json({ sessions });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    next(error);
  }
});

/**
 * GET /api/stats/sessions/:id
 * Get detailed results for a specific session.
 */
router.get('/sessions/:id', (req, res, next) => {
  try {
    const sessionId = parseInt(req.params.id);
    if (isNaN(sessionId)) {
      return res.status(400).json({ error: 'Invalid session ID' });
    }

    const results = getSessionResults(sessionId);
    res.json({ results });
  } catch (error) {
    console.error('Error fetching session results:', error);
    next(error);
  }
});

/**
 * DELETE /api/stats/reset
 * Reset all statistics (destructive operation).
 */
router.delete('/reset', (req, res, next) => {
  try {
    resetAllData();
    res.json({
      success: true,
      message: 'All statistics have been reset'
    });
  } catch (error) {
    console.error('Error resetting stats:', error);
    next(error);
  }
});

/**
 * GET /api/stats/db-info
 * Get database statistics (for debugging/monitoring).
 */
router.get('/db-info', (req, res, next) => {
  try {
    const dbStats = getDbStats();
    res.json(dbStats);
  } catch (error) {
    console.error('Error fetching DB stats:', error);
    next(error);
  }
});

module.exports = router;
