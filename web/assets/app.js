// app.js — Entry point: detects current page and initializes

import { registerSW, setupOfflineBanner } from './pwa.js';
import { initHomePage, initQuizPage, initCommandPage, initStatsPage } from './ui.js';

// PWA
registerSW();
setupOfflineBanner();

// Route by page
const path = window.location.pathname;

if (path.endsWith('index.html') || path.endsWith('/') || path === '') {
  initHomePage();
} else if (path.includes('quiz')) {
  initQuizPage();
} else if (path.includes('command')) {
  initCommandPage();
} else if (path.includes('stats')) {
  initStatsPage();
}
