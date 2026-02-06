// ui.js — All page-specific UI logic

import { ALL_DOMAINS, DOMAIN_LABELS, sessionSummary } from './scoring.js';
import { getDomainStats, getGlobalStats, getSessions, recordAnswer, saveSession, resetAll } from './storage.js';
import { selectQuestions, gradeQuizLocally } from './questionEngine.js';
import { gradeAnswer } from './api.js';

// ─── HOME PAGE ────────────────────────────────────────────────

export function initHomePage() {
  const domainContainer = document.getElementById('domain-checkboxes');
  const startBtn = document.getElementById('start-session');
  if (!domainContainer || !startBtn) return;

  // Render domain checkboxes
  domainContainer.innerHTML = ALL_DOMAINS.map(d => `
    <label class="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" value="${d}" checked
             class="domain-cb w-4 h-4 text-red-600 bg-gray-800 border-gray-600 rounded focus:ring-red-500">
      <span class="text-sm text-gray-300">${DOMAIN_LABELS[d]}</span>
    </label>
  `).join('');

  // Select / deselect all
  document.getElementById('select-all-domains')?.addEventListener('click', () => {
    domainContainer.querySelectorAll('.domain-cb').forEach(cb => cb.checked = true);
  });
  document.getElementById('deselect-all-domains')?.addEventListener('click', () => {
    domainContainer.querySelectorAll('.domain-cb').forEach(cb => cb.checked = false);
  });

  // Count buttons
  let selectedCount = 20;
  document.querySelectorAll('.count-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedCount = parseInt(btn.dataset.count);
      document.getElementById('custom-count').value = '';
      document.querySelectorAll('.count-btn').forEach(b => {
        b.classList.remove('bg-red-600', 'border-red-500');
        b.classList.add('bg-gray-800', 'border-gray-700');
      });
      btn.classList.remove('bg-gray-800', 'border-gray-700');
      btn.classList.add('bg-red-600', 'border-red-500');
    });
  });

  document.getElementById('custom-count')?.addEventListener('input', (e) => {
    const v = parseInt(e.target.value);
    if (v > 0) {
      selectedCount = Math.min(v, 50);
      document.querySelectorAll('.count-btn').forEach(b => {
        b.classList.remove('bg-red-600', 'border-red-500');
        b.classList.add('bg-gray-800', 'border-gray-700');
      });
    }
  });

  // Start session
  startBtn.addEventListener('click', () => {
    const mode = document.getElementById('setup-mode').value;
    const weakness = document.getElementById('weakness-toggle').checked;
    const domains = [...domainContainer.querySelectorAll('.domain-cb:checked')].map(cb => cb.value);

    if (domains.length === 0) {
      alert('Sélectionnez au moins un domaine.');
      return;
    }

    const params = new URLSearchParams({
      count: selectedCount,
      domains: domains.join(','),
      weakness: weakness ? '1' : '0'
    });

    window.location.href = `${mode}.html?${params}`;
  });
}

// ─── QUIZ PAGE ────────────────────────────────────────────────

export function initQuizPage() {
  const container = document.getElementById('question-container');
  if (!container || !window.location.pathname.includes('quiz')) return;

  const params = new URLSearchParams(window.location.search);
  const count = parseInt(params.get('count')) || 20;
  const domains = params.get('domains')?.split(',').filter(Boolean) || ALL_DOMAINS;
  const weakness = params.get('weakness') !== '0';

  let questions = [];
  let currentIndex = 0;
  let score = 0;
  let sessionResults = [];
  let selectedAnswers = [];

  async function start() {
    questions = await selectQuestions({ count, mode: 'quiz', domains, weaknessMode: weakness });
    if (questions.length === 0) {
      container.innerHTML = '<p class="text-gray-400">Aucune question disponible. Vérifiez votre sélection de domaines.</p>';
      return;
    }
    showQuestion();
  }

  function showQuestion() {
    if (currentIndex >= questions.length) {
      endSession();
      return;
    }

    const q = questions[currentIndex];
    selectedAnswers = [];

    // Update progress
    document.getElementById('progress-label').textContent = `Question ${currentIndex + 1} / ${questions.length}`;
    document.getElementById('score-label').textContent = `Score : ${score}`;
    document.getElementById('progress-bar').style.width = `${((currentIndex) / questions.length) * 100}%`;
    document.getElementById('domain-badge').textContent = DOMAIN_LABELS[q.domain] || q.domain;

    // Show prompt
    document.getElementById('question-prompt').textContent = q.prompt;

    // Render choices
    const choicesEl = document.getElementById('choices-container');
    choicesEl.innerHTML = '';

    if (q.type === 'true_false') {
      choicesEl.innerHTML = ['True', 'False'].map(label => `
        <button data-value="${label === 'True'}" class="choice-btn w-full text-left bg-gray-800 hover:bg-gray-750 border border-gray-700 rounded-lg px-4 py-3 text-sm transition">
          ${label}
        </button>
      `).join('');
    } else {
      const isMulti = q.type === 'multi_choice';
      choicesEl.innerHTML = (q.choices || []).map((c, i) => `
        <button data-value="${c}" data-multi="${isMulti}" class="choice-btn w-full text-left bg-gray-800 hover:bg-gray-750 border border-gray-700 rounded-lg px-4 py-3 text-sm transition flex items-center gap-3">
          <span class="flex-shrink-0 w-6 h-6 rounded${isMulti ? '' : '-full'} border-2 border-gray-600 flex items-center justify-center text-xs choice-indicator"></span>
          <span>${c}</span>
        </button>
      `).join('');

      if (isMulti) {
        choicesEl.insertAdjacentHTML('beforebegin',
          '<p class="text-xs text-gray-500 mb-2">Plusieurs réponses possibles</p>'
        );
      }
    }

    // Wire choice buttons
    choicesEl.querySelectorAll('.choice-btn').forEach(btn => {
      btn.addEventListener('click', () => handleChoiceClick(btn, q));
    });

    // Hide feedback, show submit and skip
    document.getElementById('feedback-container').classList.add('hidden');
    document.getElementById('btn-next').classList.add('hidden');
    document.getElementById('btn-submit').classList.remove('hidden');
    document.getElementById('btn-skip').classList.remove('hidden');
    document.getElementById('btn-submit').onclick = () => submitQuiz(q);
    document.getElementById('btn-skip').onclick = () => skipQuestion();
  }

  function skipQuestion() {
    // Record as incorrect (skipped)
    sessionResults.push({ domain: questions[currentIndex].domain, correct: false });
    recordAnswer(questions[currentIndex].domain, false);
    currentIndex++;
    showQuestion();
  }

  function handleChoiceClick(btn, q) {
    const value = btn.dataset.value;
    const isMulti = btn.dataset.multi === 'true';

    if (q.type === 'true_false') {
      // Single select for T/F
      document.querySelectorAll('.choice-btn').forEach(b => {
        b.classList.remove('border-red-500', 'bg-red-900/30');
        b.classList.add('border-gray-700');
      });
      btn.classList.remove('border-gray-700');
      btn.classList.add('border-red-500', 'bg-red-900/30');
      selectedAnswers = [value === 'true'];
    } else if (isMulti) {
      const idx = selectedAnswers.indexOf(value);
      if (idx >= 0) {
        selectedAnswers.splice(idx, 1);
        btn.classList.remove('border-red-500', 'bg-red-900/30');
        btn.classList.add('border-gray-700');
        btn.querySelector('.choice-indicator').textContent = '';
      } else {
        selectedAnswers.push(value);
        btn.classList.remove('border-gray-700');
        btn.classList.add('border-red-500', 'bg-red-900/30');
        btn.querySelector('.choice-indicator').textContent = '✓';
      }
    } else {
      // Single choice
      document.querySelectorAll('.choice-btn').forEach(b => {
        b.classList.remove('border-red-500', 'bg-red-900/30');
        b.classList.add('border-gray-700');
        b.querySelector('.choice-indicator').textContent = '';
      });
      btn.classList.remove('border-gray-700');
      btn.classList.add('border-red-500', 'bg-red-900/30');
      btn.querySelector('.choice-indicator').textContent = '●';
      selectedAnswers = [value];
    }
  }

  async function submitQuiz(q) {
    if (selectedAnswers.length === 0) return;

    const userAnswer = q.type === 'multi_choice' ? selectedAnswers :
                       q.type === 'true_false' ? selectedAnswers[0] :
                       selectedAnswers[0];

    // Local grading
    const localResult = gradeQuizLocally(q, userAnswer);
    let explanation = '';

    // Try LLM explanation
    if (navigator.onLine) {
      try {
        const gradeResult = await gradeAnswer({ mode: 'quiz', question: q, userAnswer });
        explanation = gradeResult.explanation || '';
      } catch { /* ignore */ }
    }

    // Record
    const correct = localResult.isCorrect;
    if (correct) score++;
    recordAnswer(q.domain, correct);
    sessionResults.push({ domain: q.domain, correct });

    // Show feedback
    showFeedback(correct, q, userAnswer, explanation);

    // Disable choices
    document.querySelectorAll('.choice-btn').forEach(b => b.disabled = true);
    document.getElementById('btn-submit').classList.add('hidden');
    document.getElementById('btn-skip').classList.add('hidden');
    document.getElementById('btn-next').classList.remove('hidden');
    document.getElementById('btn-next').onclick = () => {
      // Remove multi-choice hint if present
      const hint = document.querySelector('#choices-container')?.previousElementSibling;
      if (hint && hint.tagName === 'P' && hint.classList.contains('text-xs')) hint.remove();
      currentIndex++;
      showQuestion();
    };
  }

  function showFeedback(correct, q, userAnswer, explanation) {
    const fb = document.getElementById('feedback-container');
    fb.classList.remove('hidden', 'border-green-700', 'border-red-700');
    fb.classList.add(correct ? 'border-green-700' : 'border-red-700');

    document.getElementById('feedback-icon').textContent = correct ? '✅' : '❌';
    document.getElementById('feedback-title').textContent = correct ? 'Bonne réponse !' : 'Mauvaise réponse';

    const answerEl = document.getElementById('feedback-answer');
    if (!correct) {
      const expected = Array.isArray(q.answer) ? q.answer.join(', ') : String(q.answer);
      answerEl.innerHTML = `<span class="text-gray-500">Réponse correcte :</span> <strong>${expected}</strong>`;
    } else {
      answerEl.textContent = '';
    }

    document.getElementById('feedback-explanation').textContent = explanation || '';
    document.getElementById('score-label').textContent = `Score : ${score}`;
  }

  async function endSession() {
    document.getElementById('question-container').classList.add('hidden');
    document.getElementById('feedback-container').classList.add('hidden');
    document.getElementById('btn-submit').classList.add('hidden');
    document.getElementById('btn-next').classList.add('hidden');
    document.getElementById('progress-bar').style.width = '100%';

    const summary = sessionSummary(sessionResults);

    // Build results array for database
    const results = sessionResults.map((r, i) => ({
      domain: r.domain,
      questionText: questions[i]?.prompt || null,
      userAnswer: null, // Could be stored if needed
      correctAnswer: null,
      correct: r.correct
    }));

    await saveSession({
      mode: 'quiz',
      score,
      total: questions.length,
      results
    });

    const endEl = document.getElementById('session-end');
    endEl.classList.remove('hidden');
    document.getElementById('final-score').textContent = `${score} / ${questions.length} (${Math.round((score / questions.length) * 100)}%)`;

    const summaryEl = document.getElementById('domain-summary');
    summaryEl.innerHTML = '<h3 class="font-semibold mb-3">Résultats par domaine</h3>' +
      Object.entries(summary).map(([d, s]) => {
        const pct = s.accuracy;
        const color = pct >= 80 ? 'text-green-400' : pct >= 50 ? 'text-yellow-400' : 'text-red-400';
        return `<div class="flex justify-between text-sm py-1 border-b border-gray-800">
          <span class="text-gray-300">${DOMAIN_LABELS[d] || d}</span>
          <span class="${color} font-mono">${s.correct}/${s.total} (${pct}%)</span>
        </div>`;
      }).join('');
  }

  start();
}

// ─── COMMAND PAGE ─────────────────────────────────────────────

export function initCommandPage() {
  const container = document.getElementById('question-container');
  if (!container || !window.location.pathname.includes('command')) return;

  const params = new URLSearchParams(window.location.search);
  const count = parseInt(params.get('count')) || 10;
  const domains = params.get('domains')?.split(',').filter(Boolean) || ALL_DOMAINS;
  const weakness = params.get('weakness') !== '0';

  let questions = [];
  let currentIndex = 0;
  let score = 0;
  let sessionResults = [];

  async function start() {
    questions = await selectQuestions({ count, mode: 'command', domains, weaknessMode: weakness });
    if (questions.length === 0) {
      container.innerHTML = '<p class="text-gray-400">Aucune question disponible.</p>';
      return;
    }
    showQuestion();
  }

  function showQuestion() {
    if (currentIndex >= questions.length) {
      endSession();
      return;
    }

    const q = questions[currentIndex];

    document.getElementById('progress-label').textContent = `Question ${currentIndex + 1} / ${questions.length}`;
    document.getElementById('score-label').textContent = `Score : ${score}`;
    document.getElementById('progress-bar').style.width = `${((currentIndex) / questions.length) * 100}%`;
    document.getElementById('domain-badge').textContent = DOMAIN_LABELS[q.domain] || q.domain;
    document.getElementById('question-prompt').textContent = q.prompt;

    const input = document.getElementById('command-input');
    input.value = '';
    input.disabled = false;
    input.focus();

    document.getElementById('feedback-container').classList.add('hidden');
    document.getElementById('grading-loader').classList.add('hidden');
    document.getElementById('btn-next').classList.add('hidden');
    document.getElementById('btn-submit').classList.remove('hidden');
    document.getElementById('btn-skip').classList.remove('hidden');

    // Enter key submits
    input.onkeydown = (e) => {
      if (e.key === 'Enter') submitCommand(q);
    };
    document.getElementById('btn-submit').onclick = () => submitCommand(q);
    document.getElementById('btn-skip').onclick = () => skipCommandQuestion();
  }

  function skipCommandQuestion() {
    // Record as incorrect (skipped)
    sessionResults.push({ domain: questions[currentIndex].domain, correct: false });
    recordAnswer(questions[currentIndex].domain, false);
    currentIndex++;
    showQuestion();
  }

  async function submitCommand(q) {
    const input = document.getElementById('command-input');
    const userAnswer = input.value.trim();
    if (!userAnswer) return;

    input.disabled = true;
    document.getElementById('btn-submit').classList.add('hidden');
    document.getElementById('grading-loader').classList.remove('hidden');

    let result;
    try {
      result = await gradeAnswer({ mode: 'command', question: q, userAnswer });
    } catch (e) {
      // Offline or error: basic local matching
      const ideal = (q.idealAnswer || '').toLowerCase().trim();
      const variants = (q.acceptedVariants || []).map(v => v.toLowerCase().trim());
      const userLower = userAnswer.toLowerCase().trim();
      const isCorrect = userLower === ideal || variants.includes(userLower);
      result = {
        isCorrect,
        score: isCorrect ? 1 : 0,
        idealAnswer: q.idealAnswer || 'N/A',
        explanation: 'Correction locale (serveur indisponible)',
        acceptedVariants: q.acceptedVariants || []
      };
    }

    document.getElementById('grading-loader').classList.add('hidden');

    const correct = result.isCorrect;
    if (correct) score++;
    recordAnswer(q.domain, correct);
    sessionResults.push({ domain: q.domain, correct });

    // Show feedback
    const fb = document.getElementById('feedback-container');
    fb.classList.remove('hidden', 'border-green-700', 'border-red-700');
    fb.classList.add(correct ? 'border-green-700' : 'border-red-700');
    document.getElementById('feedback-icon').textContent = correct ? '✅' : '❌';
    document.getElementById('feedback-title').textContent = correct ? 'Bonne réponse !' : 'Mauvaise réponse';
    document.getElementById('ideal-answer').textContent = result.idealAnswer || q.idealAnswer || '';
    document.getElementById('feedback-explanation').textContent = result.explanation || '';

    // Variants
    const variantsEl = document.getElementById('feedback-variants');
    const variantsList = document.getElementById('variants-list');
    if (result.acceptedVariants && result.acceptedVariants.length > 0) {
      variantsEl.classList.remove('hidden');
      variantsList.innerHTML = result.acceptedVariants.map(v =>
        `<code class="block bg-gray-950 text-gray-400 px-3 py-1 rounded text-xs font-mono">${v}</code>`
      ).join('');
    } else {
      variantsEl.classList.add('hidden');
    }

    document.getElementById('score-label').textContent = `Score : ${score}`;
    document.getElementById('btn-skip').classList.add('hidden');
    document.getElementById('btn-next').classList.remove('hidden');
    document.getElementById('btn-next').onclick = () => {
      currentIndex++;
      showQuestion();
    };
  }

  async function endSession() {
    document.getElementById('question-container').classList.add('hidden');
    document.getElementById('feedback-container').classList.add('hidden');
    document.getElementById('grading-loader').classList.add('hidden');
    document.getElementById('btn-submit').classList.add('hidden');
    document.getElementById('btn-next').classList.add('hidden');
    document.getElementById('progress-bar').style.width = '100%';

    const summary = sessionSummary(sessionResults);

    // Build results array for database
    const results = sessionResults.map((r, i) => ({
      domain: r.domain,
      questionText: questions[i]?.prompt || null,
      userAnswer: null, // Could be stored if needed
      correctAnswer: null,
      correct: r.correct
    }));

    await saveSession({
      mode: 'command',
      score,
      total: questions.length,
      results
    });

    const endEl = document.getElementById('session-end');
    endEl.classList.remove('hidden');
    document.getElementById('final-score').textContent = `${score} / ${questions.length} (${Math.round((score / questions.length) * 100)}%)`;

    const summaryEl = document.getElementById('domain-summary');
    summaryEl.innerHTML = '<h3 class="font-semibold mb-3">Résultats par domaine</h3>' +
      Object.entries(summary).map(([d, s]) => {
        const pct = s.accuracy;
        const color = pct >= 80 ? 'text-green-400' : pct >= 50 ? 'text-yellow-400' : 'text-red-400';
        return `<div class="flex justify-between text-sm py-1 border-b border-gray-800">
          <span class="text-gray-300">${DOMAIN_LABELS[d] || d}</span>
          <span class="${color} font-mono">${s.correct}/${s.total} (${pct}%)</span>
        </div>`;
      }).join('');
  }

  start();
}

// ─── STATS PAGE ───────────────────────────────────────────────

export function initStatsPage() {
  const statsEl = document.getElementById('domain-stats');
  if (!statsEl) return;

  async function render() {
    // Global
    const global = await getGlobalStats();
    const accuracy = global.accuracy || (global.total > 0 ? Math.round((global.correct / global.total) * 100) : 0);
    document.getElementById('global-accuracy').textContent = global.total > 0 ? `${accuracy}%` : '—';
    document.getElementById('total-correct').textContent = global.correct || 0;
    document.getElementById('total-attempts').textContent = global.total || 0;

    // Per domain
    const domainStats = await getDomainStats();
    statsEl.innerHTML = ALL_DOMAINS.map(d => {
      const s = domainStats[d] || { correct: 0, total: 0 };
      const pct = s.accuracy !== undefined ? s.accuracy : (s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0);
      const barColor = s.total === 0 ? 'bg-gray-700' :
                       pct >= 80 ? 'bg-green-500' :
                       pct >= 50 ? 'bg-yellow-500' : 'bg-red-500';
      return `
        <div>
          <div class="flex justify-between text-sm mb-1">
            <span class="text-gray-300">${DOMAIN_LABELS[d]}</span>
            <span class="text-gray-400">${s.total > 0 ? `${s.correct}/${s.total} (${pct}%)` : 'Aucune donnée'}</span>
          </div>
          <div class="w-full bg-gray-800 rounded-full h-2">
            <div class="${barColor} h-2 rounded-full transition-all" style="width: ${s.total > 0 ? pct : 0}%"></div>
          </div>
        </div>`;
    }).join('');

    // Sessions
    const sessions = await getSessions();
    const sessionsList = document.getElementById('sessions-list');
    if (sessions.length === 0) {
      sessionsList.innerHTML = '<p class="text-gray-500 text-sm">Aucune session enregistrée.</p>';
    } else {
      sessionsList.innerHTML = sessions.slice(0, 20).map(s => {
        const date = new Date(s.created_at || s.date).toLocaleDateString('fr-FR', {
          day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
        const pct = s.accuracy !== undefined ? s.accuracy : Math.round((s.score / s.total) * 100);
        const modeLabel = s.mode === 'quiz' ? 'Quiz' : 'Commande';
        return `
          <div class="flex justify-between items-center bg-gray-800/50 rounded-lg px-4 py-3 text-sm">
            <div>
              <span class="text-gray-300">${modeLabel}</span>
              <span class="text-gray-600 ml-2">${date}</span>
            </div>
            <span class="font-mono ${pct >= 80 ? 'text-green-400' : pct >= 50 ? 'text-yellow-400' : 'text-red-400'}">${s.score}/${s.total} (${pct}%)</span>
          </div>`;
      }).join('');
    }
  }

  render();

  // Reset button
  document.getElementById('btn-reset')?.addEventListener('click', async () => {
    if (confirm('Réinitialiser toutes les statistiques ? Cette action est irréversible.')) {
      await resetAll();
      await render();
    }
  });
}
