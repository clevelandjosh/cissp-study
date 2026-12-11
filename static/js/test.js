/**
 * test.js  —  CertPrep exam logic
 *
 * Responsibilities:
 *  - Countdown timer (server-authoritative start value)
 *  - Question navigation (prev / next / dot nav)
 *  - Answer submission via fetch + feedback display
 *  - Live score display in status bar
 *  - Auto-finish when timer reaches 0
 *  - Restore state from server for already-answered questions
 *  - Track selections in JS object (not DOM) for reliable submission
 */

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
const testDataEl = document.getElementById('test-data');
const testData   = JSON.parse(testDataEl.textContent);

let remainingSeconds = testData.remainingSeconds;
const UNLIMITED      = (remainingSeconds <= 0 && testData.remainingSeconds === 0);
const totalQuestions = testData.totalQuestions;

// Track answered questions: key = qIndex, value = { correct, correctAnswers }
const answered = {};

// Track current selections per question: key = qIndex, value = Set of selected answer texts
const selections = {};

let currentIndex = 0;
let timerInterval = null;
let numCorrect  = 0;
let numAnswered = 0;

// ---------------------------------------------------------------------------
// Selection tracking  (JS Set — not DOM queries — so submission is reliable)
// ---------------------------------------------------------------------------
function initSelections() {
  document.querySelectorAll('.question-card').forEach(card => {
    const idx = parseInt(card.dataset.index ?? card.id.replace('qcard-', ''), 10);
    selections[idx] = new Set();

    card.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach(input => {
      input.addEventListener('change', () => {
        const type = card.dataset.type;
        if (type === 'single') {
          // Explicitly uncheck every other radio in this question group
          card.querySelectorAll('input[type="radio"]').forEach(r => {
            if (r !== input) r.checked = false;
          });
          // Replace JS Set with only the newly selected value
          selections[idx].clear();
          if (input.checked) selections[idx].add(input.value);
        } else {
          // Checkbox: add or remove
          if (input.checked) selections[idx].add(input.value);
          else               selections[idx].delete(input.value);
        }
      });
    });
  });
}

// ---------------------------------------------------------------------------
// Restore previously answered questions (page refresh recovery)
// ---------------------------------------------------------------------------
function restoreExistingAnswers() {
  const existing = testData.existingAnswers || {};
  for (const [idxStr, data] of Object.entries(existing)) {
    const idx = parseInt(idxStr, 10);
    answered[idx] = { correct: data.correct, correctAnswers: [] };
    if (data.correct) numCorrect++;
    numAnswered++;

    // Lock inputs on the card
    lockInputs(idx);
    markNavDot(idx, data.correct);

    // Show minimal feedback (we don't have correctAnswers at restore time, only after next submit)
    const feedbackEl = document.getElementById(`feedback-${idx}`);
    if (feedbackEl) {
      const headerEl = document.getElementById(`feedback-header-${idx}`);
      headerEl.textContent = data.correct ? '✔ Correct' : '✘ Incorrect';
      headerEl.className = data.correct ? 'feedback-header correct' : 'feedback-header incorrect';
      feedbackEl.classList.remove('hidden');
    }

    // Swap Submit → Next button
    swapToNext(idx);
  }
  updateScoreDisplay();
}

// ---------------------------------------------------------------------------
// Timer
// ---------------------------------------------------------------------------
function formatTime(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function updateTimerDisplay() {
  const el = document.getElementById('timer');
  if (!el) return;
  el.textContent = formatTime(remainingSeconds);
  // Colour warnings
  if (remainingSeconds <= 60)  { el.className = 'status-value timer danger';  }
  else if (remainingSeconds <= 300) { el.className = 'status-value timer warning'; }
  else                         { el.className = 'status-value timer'; }
}

function startTimer() {
  if (UNLIMITED) {
    document.getElementById('timer').textContent = '∞';
    return;
  }
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    remainingSeconds--;
    updateTimerDisplay();
    if (remainingSeconds <= 0) {
      clearInterval(timerInterval);
      finishTest(/*timeUp=*/true);
    }
  }, 1000);
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
function showCard(index) {
  document.querySelectorAll('.question-card').forEach(c => c.classList.remove('active'));
  document.querySelectorAll('.nav-dot').forEach(d => d.classList.remove('active'));

  const card = document.getElementById(`qcard-${index}`);
  const dot  = document.querySelector(`.nav-dot[data-index="${index}"]`);
  if (card) card.classList.add('active');
  if (dot)  dot.classList.add('active');

  document.getElementById('progress-display').textContent = `${index + 1} / ${totalQuestions}`;
  currentIndex = index;
}

function navigate(fromIndex, direction) {
  const target = fromIndex + direction;
  if (target < 0 || target >= totalQuestions) return;
  showCard(target);
}

// Wire up navigator dots
document.querySelectorAll('.nav-dot').forEach(dot => {
  dot.addEventListener('click', () => {
    const idx = parseInt(dot.dataset.index, 10);
    showCard(idx);
  });
});

// ---------------------------------------------------------------------------
// Answer submission
// ---------------------------------------------------------------------------
async function submitAnswer(qIndex) {
  const card = document.getElementById(`qcard-${qIndex}`);
  const type = card.dataset.type;

  // Read from JS Set — never query DOM :checked state
  const sel = selections[qIndex] ?? new Set();
  const selected = Array.from(sel);

  if (selected.length === 0) {
    const msg = (type === 'multiple') ? 'Please select at least one answer.' : 'Please select an answer.';
    flashError(qIndex, msg);
    return;
  }

  // Disable submit button to prevent double-click
  const submitBtn = document.getElementById(`btn-submit-${qIndex}`);
  submitBtn.disabled = true;
  submitBtn.textContent = 'Checking…';

  try {
    const resp = await fetch('/api/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question_index: qIndex, selected }),
    });
    const result = await resp.json();

    if (result.error) { flashError(qIndex, result.error); submitBtn.disabled = false; return; }

    // Update tracking
    answered[qIndex] = { correct: result.correct, correctAnswers: result.correct_answers };
    numCorrect  = result.num_correct;
    numAnswered = result.num_answered;

    updateScoreDisplay();
    lockInputs(qIndex);
    showFeedback(qIndex, result);
    markNavDot(qIndex, result.correct);
    swapToNext(qIndex);

  } catch (err) {
    console.error(err);
    flashError(qIndex, 'Network error — please try again.');
    submitBtn.disabled = false;
    submitBtn.textContent = 'Check Answer';
  }
}

function clearSelection(qIndex) {
  const card = document.getElementById(`qcard-${qIndex}`);
  if (!card) return;

  // Reset JS Set
  selections[qIndex] = new Set();

  // Reset DOM inputs
  card.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach(input => {
    input.checked = false;
  });

  // Hide any error/feedback that was shown before submission
  if (!answered[qIndex]) {
    const feedbackEl = document.getElementById(`feedback-${qIndex}`);
    if (feedbackEl) feedbackEl.classList.add('hidden');
  }
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------
function flashError(qIndex, msg) {
  const feedbackEl = document.getElementById(`feedback-${qIndex}`);
  const headerEl   = document.getElementById(`feedback-header-${qIndex}`);
  const bodyEl     = document.getElementById(`feedback-body-${qIndex}`);
  headerEl.textContent = '⚠ ' + msg;
  headerEl.className   = 'feedback-header warning';
  bodyEl.textContent   = '';
  feedbackEl.classList.remove('hidden');
}

function showFeedback(qIndex, result) {
  const feedbackEl = document.getElementById(`feedback-${qIndex}`);
  const headerEl   = document.getElementById(`feedback-header-${qIndex}`);
  const bodyEl     = document.getElementById(`feedback-body-${qIndex}`);

  headerEl.textContent = result.correct ? '✔ Correct!' : '✘ Incorrect';
  headerEl.className   = result.correct ? 'feedback-header correct' : 'feedback-header incorrect';

  let bodyHTML = '';
  if (!result.correct) {
    bodyHTML += `<strong>Correct answer(s):</strong> ${result.correct_answers.join(', ')}<br/>`;
  }
  if (result.explanation) {
    bodyHTML += `<p class="explanation">${result.explanation}</p>`;
  }
  bodyEl.innerHTML = bodyHTML;
  feedbackEl.classList.remove('hidden');
}

function lockInputs(qIndex) {
  const card = document.getElementById(`qcard-${qIndex}`);
  if (!card) return;
  card.querySelectorAll(`input[name="q${qIndex}"]`).forEach(inp => {
    inp.disabled = true;
  });
  // Style answered labels
  card.querySelectorAll('.answer-label').forEach(lbl => {
    lbl.classList.add('locked');
  });
}

function swapToNext(qIndex) {
  const submitBtn = document.getElementById(`btn-submit-${qIndex}`);
  const nextBtn   = document.getElementById(`btn-next-${qIndex}`);
  if (submitBtn) submitBtn.classList.add('hidden');
  if (nextBtn)   nextBtn.classList.remove('hidden');
}

function markNavDot(qIndex, correct) {
  const dot = document.querySelector(`.nav-dot[data-index="${qIndex}"]`);
  if (!dot) return;
  dot.classList.remove('answered-correct', 'answered-incorrect');
  dot.classList.add(correct ? 'answered-correct' : 'answered-incorrect');
}

function updateScoreDisplay() {
  const el = document.getElementById('score-display');
  if (!el) return;
  if (numAnswered === 0) {
    el.textContent = '— %';
    return;
  }
  const pct = Math.round((numCorrect / numAnswered) * 100);
  el.textContent = `${pct}% (${numCorrect}/${numAnswered})`;
  // Colour the score
  if (pct >= 80)      el.className = 'status-value score-good';
  else if (pct >= 60) el.className = 'status-value score-ok';
  else                el.className = 'status-value score-bad';
}

// ---------------------------------------------------------------------------
// Finish test
// ---------------------------------------------------------------------------
function finishTest(timeUp = false) {
  if (timerInterval) clearInterval(timerInterval);

  if (timeUp) {
    const banner = document.createElement('div');
    banner.className = 'time-up-banner';
    banner.textContent = '⏰ Time is up! Redirecting to results…';
    document.body.prepend(banner);
  }

  setTimeout(() => { window.location.href = '/results'; }, timeUp ? 1500 : 0);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
initSelections();           // attach change listeners BEFORE restoring state
restoreExistingAnswers();
startTimer();
showCard(0);
