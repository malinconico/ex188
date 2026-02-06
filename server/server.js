require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimiter = require('./lib/rateLimit');

// Import routes
const generateRoute = require('./routes/generate');
const gradeRoute = require('./routes/grade');
const sessionsRoute = require('./routes/sessions');
const statsRoute = require('./routes/stats');

// Validate environment
if (!process.env.OPENAI_API_KEY) {
  console.error('ERROR: OPENAI_API_KEY environment variable is required');
  console.error('Please create a .env file with your OpenAI API key');
  process.exit(1);
}

// Create Express app
const app = express();
const PORT = process.env.PORT || 8787;

// Middleware
app.use(express.json({ limit: '1mb' }));
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.ALLOWED_ORIGINS?.split(',')
    : '*',
  credentials: true
}));

// Apply rate limiting to all routes
app.use(rateLimiter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'ex280-trainer-server'
  });
});

// API routes
app.use('/api/generate', generateRoute);
app.use('/api/grade', gradeRoute);
app.use('/api/sessions', sessionsRoute);
app.use('/api/stats', statsRoute);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: `Route ${req.method} ${req.path} not found`
  });
});

// Error handler middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);

  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log('=================================');
  console.log('🚀 EX280 Trainer Server Started');
  console.log('=================================');
  console.log(`Port: ${PORT}`);
  console.log(`Host: 0.0.0.0 (accessible sur le réseau)`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
  console.log('=================================');
  console.log('Available endpoints:');
  console.log(`  POST   /api/generate     - Generate questions`);
  console.log(`  POST   /api/grade        - Grade answers`);
  console.log(`  POST   /api/sessions     - Save quiz session`);
  console.log(`  GET    /api/stats        - Get all statistics`);
  console.log(`  GET    /api/stats/...    - Get specific stats`);
  console.log(`  DELETE /api/stats/reset  - Reset all data`);
  console.log(`  GET    /api/health       - Health check`);
  console.log('=================================');
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});
