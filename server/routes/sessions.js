// sessions.js — API route for session persistence
const express = require('express');
const router = express.Router();
const { createSession } = require('../lib/database');
const { validateSession } = require('../lib/validators');

/**
 * POST /api/sessions
 * Create a new quiz session with results.
 *
 * Body:
 * {
 *   mode: 'quiz' | 'command',
 *   score: number,
 *   total: number,
 *   results: [
 *     {
 *       domain: string,
 *       questionText?: string,
 *       userAnswer?: string,
 *       correctAnswer?: string,
 *       correct: boolean
 *     }
 *   ]
 * }
 */
router.post('/', (req, res, next) => {
  try {
    const sessionData = req.body;

    // Validate input
    const validation = validateSession(sessionData);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Invalid session data',
        details: validation.errors
      });
    }

    // Save to database
    const sessionId = createSession(sessionData);

    res.status(201).json({
      success: true,
      sessionId,
      message: 'Session saved successfully'
    });

  } catch (error) {
    console.error('Error saving session:', error);
    next(error);
  }
});

module.exports = router;
