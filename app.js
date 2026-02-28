'use strict';
/* ============================================================
   StudyQuest – Frontend Application
   All API calls go to :3000/api/*
   ============================================================ */

const API = 'http://localhost:3000/api';
let currentUser = null;
let currentTopic = null;
let quizQuestions = [];
let quizIndex = 0;
let quizCorrect = 0;
let quizWrong = 0;
let timerInterval = null;
let timerLeft = 15;

// ══════════════════════════════════════════════════════════════
//  PAGE NAVIGATION  (Slide / Fade / Zoom transitions)
// ══════════════════════════════════════════════════════════════
const transitionMap = {
    'home→quiz': 'slide-left',
    'quiz→results': 'zoom',
    'results→home': 'fade',
    'home→dashboard': 'slide-left',
    'dashboard→home': 'slide-right',
    'dashboard→profile': 'zoom',
    'profile→dashboard': 'slide-right',
    'home→profile': 'zoom',
};
let currentPage = null;

function navigateTo(target) {
    const from = currentPage;
    const key = `${from}→${target}`;
    const type = transitionMap[key] || 'fade';

    const outEl = from ? document.getElementById(`page-${from}`) : null;
    const inEl = document.getElementById(`page-${target}`);

    // Flash overlay briefly
    const overlay = document.getElementById('transition-overlay');
    overlay.classList.add('flash');
    setTimeout(() => overlay.classList.remove('flash'), 200);

    if (outEl) {
        if (type === 'slide-left') { outEl.classList.add('slide-out-left'); }
        else if (type === 'slide-right') { outEl.style.transform = 'translateX(100%)'; outEl.style.opacity = '0'; }
        else if (type === 'zoom') { outEl.classList.add('zoom-in'); }
        else { outEl.classList.add('fade-out'); }
        setTimeout(() => {
            outEl.classList.remove('active', 'slide-out-left', 'zoom-in', 'fade-out');
            outEl.style.transform = '';
            outEl.style.opacity = '';
        }, 450);
    }

    // Small delay then show new page
    setTimeout(() => {
        inEl.classList.remove('slide-out-left', 'slide-out-right', 'zoom-in', 'fade-out');
        if (type === 'slide-right') {
            inEl.style.transform = 'translateX(-60%)'; inEl.style.opacity = '0';
            requestAnimationFrame(() => { inEl.classList.add('active'); inEl.style.transform = ''; inEl.style.opacity = ''; });
        } else {
            inEl.classList.add('active');
        }
        currentPage = target;
        onPageEnter(target);
    }, 50);
}

function onPageEnter(page) {
    updateNavHighlight(page);
    if (page === 'home') loadHome();
    if (page === 'dashboard') loadDashboard();
    if (page === 'profile') loadProfile();
}

function updateNavHighlight(page) {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const map = { home: 'nav-home', dashboard: 'nav-dashboard', profile: 'nav-profile' };
    if (map[page]) document.getElementById(map[page])?.classList.add('active');
}

// ══════════════════════════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════════════════════════
function switchTab(tab) {
    document.getElementById('tab-login').classList.toggle('active', tab === 'login');
    document.getElementById('tab-register').classList.toggle('active', tab === 'register');
    document.getElementById('form-login').classList.toggle('active', tab === 'login');
    document.getElementById('form-register').classList.toggle('active', tab === 'register');
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('reg-error').classList.add('hidden');
}

function togglePw(inputId, btn) {
    const inp = document.getElementById(inputId);
    inp.type = inp.type === 'password' ? 'text' : 'password';
    btn.textContent = inp.type === 'password' ? '👁' : '🙈';
}

function setAuthLoading(form, loading) {
    const btn = document.getElementById(`${form}-btn`);
    const text = document.getElementById(`${form}-btn-text`);
    const spinner = document.getElementById(`${form}-spinner`);
    btn.disabled = loading;
    text.style.display = loading ? 'none' : 'inline';
    spinner.classList.toggle('hidden', !loading);
}

function showAuthError(form, msg) {
    const el = document.getElementById(`${form}-error`);
    el.textContent = msg;
    el.classList.remove('hidden');
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    document.getElementById('login-error').classList.add('hidden');
    setAuthLoading('login', true);
    try {
        const resp = await fetch(`${API}/auth/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await resp.json();
        if (!resp.ok) { showAuthError('login', data.error); return; }
        onAuthSuccess(data);
    } catch { showAuthError('login', 'Cannot connect to server. Make sure the server is running.'); }
    finally { setAuthLoading('login', false); }
}

async function handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const confirm = document.getElementById('reg-confirm').value;
    document.getElementById('reg-error').classList.add('hidden');
    if (password !== confirm) { showAuthError('reg', 'Passwords do not match.'); return; }
    setAuthLoading('reg', true);
    try {
        const resp = await fetch(`${API}/auth/register`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });
        const data = await resp.json();
        if (!resp.ok) { showAuthError('reg', data.error); return; }
        onAuthSuccess(data);
    } catch { showAuthError('reg', 'Cannot connect to server. Make sure the server is running.'); }
    finally { setAuthLoading('reg', false); }
}

function onAuthSuccess(data) {
    currentUser = { id: data.userId, ...data.user };
    sessionStorage.setItem('sq_user', JSON.stringify(currentUser));
    // Hide auth overlay with a nice fade
    const overlay = document.getElementById('auth-overlay');
    overlay.style.opacity = '0'; overlay.style.transition = 'opacity 0.4s';
    setTimeout(() => { overlay.classList.add('hidden'); overlay.style.opacity = ''; }, 400);
    navigateTo('home');
}

function logout() {
    currentUser = null;
    sessionStorage.removeItem('sq_user');
    // Show auth overlay
    const overlay = document.getElementById('auth-overlay');
    overlay.classList.remove('hidden');
    overlay.style.opacity = '0';
    requestAnimationFrame(() => { overlay.style.transition = 'opacity 0.4s'; overlay.style.opacity = '1'; });
    // Deactivate all pages
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    currentPage = null;
}

// ══════════════════════════════════════════════════════════════
//  HOME PAGE
// ══════════════════════════════════════════════════════════════
async function loadHome() {
    if (!currentUser) return;
    try {
        const [userData, progress, badges] = await Promise.all([
            fetch(`${API}/user?uid=${currentUser.id}`).then(r => r.json()),
            fetch(`${API}/progress?uid=${currentUser.id}`).then(r => r.json()),
            fetch(`${API}/badges?uid=${currentUser.id}`).then(r => r.json()),
        ]);
        // Update currentUser cache
        currentUser = { ...currentUser, ...userData };

        // Hero
        document.getElementById('hero-name').textContent = userData.name.split(' ')[0];
        document.getElementById('hero-level').textContent = userData.level;
        document.getElementById('home-streak-count').textContent = userData.streak;

        // XP bar (animate in)
        document.getElementById('xp-current').textContent = userData.xp;
        document.getElementById('xp-next').textContent = userData.next;
        document.getElementById('xp-lvl-current').textContent = userData.level;
        document.getElementById('xp-lvl-next').textContent = userData.level + 1;
        setTimeout(() => {
            document.getElementById('xp-bar').style.width = userData.pct + '%';
        }, 300);

        // Stats
        document.getElementById('stat-badges').textContent = badges.length;

        // Fetch quiz results for accuracy
        const results = await fetch(`${API}/progress?uid=${currentUser.id}`).then(r => r.json());
        const avgScore = Object.values(results).filter(v => v > 0);
        document.getElementById('stat-accuracy').textContent = avgScore.length
            ? Math.round(avgScore.reduce((a, b) => a + b, 0) / avgScore.length) + '%' : '—';

        // Topic levels from progress
        const topicLevel = (score) => `Level ${Math.max(1, Math.floor(score / 20) + 1)}`;
        document.getElementById('tp-math').textContent = topicLevel(progress.Math);
        document.getElementById('tp-sci').textContent = topicLevel(progress.Science);
        document.getElementById('tp-hist').textContent = topicLevel(progress.History);
        document.getElementById('tp-lang').textContent = topicLevel(progress.Language);

        // Quiz count
        fetch(`http://localhost:3000/api/progress?uid=${currentUser.id}`)
            .then(r => r.json()).then(data => {
                const done = Object.values(data).filter(v => v > 0).length;
                document.getElementById('stat-quizzes').textContent = done > 0 ? done * 3 : 0;
            });

    } catch (err) { console.error('loadHome error:', err); }
}

// ══════════════════════════════════════════════════════════════
//  QUIZ
// ══════════════════════════════════════════════════════════════
async function startQuiz(topic) {
    currentTopic = topic;
    quizIndex = 0;
    quizCorrect = 0;
    quizWrong = 0;
    quizQuestions = [];

    navigateTo('quiz');
    document.getElementById('quiz-topic-title').textContent = topic;
    document.getElementById('quiz-score-display').textContent = '0';
    document.getElementById('answers-grid').innerHTML = '<div class="spinner-overlay"><div class="spinner"></div></div>';

    try {
        const data = await fetch(`${API}/quiz/${topic}`).then(r => r.json());
        quizQuestions = data.questions;
        document.getElementById('q-total').textContent = quizQuestions.length;
        renderQuestion();
    } catch { showToast('Failed to load quiz. Server running?'); }
}

function retryQuiz() { if (currentTopic) startQuiz(currentTopic); }

function renderQuestion() {
    if (quizIndex >= quizQuestions.length) { endQuiz(); return; }

    const q = quizQuestions[quizIndex];
    const total = quizQuestions.length;

    document.getElementById('q-current').textContent = quizIndex + 1;
    document.getElementById('quiz-progress-bar').style.width = ((quizIndex / total) * 100) + '%';
    document.getElementById('question-text').textContent = q.question;

    // Answers
    const grid = document.getElementById('answers-grid');
    grid.innerHTML = '';
    q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn';
        btn.textContent = opt;
        btn.onclick = () => handleAnswer(i, q.answer, btn);
        grid.appendChild(btn);
    });

    // Animate question card in
    const card = document.getElementById('question-card');
    card.style.transform = 'translateY(20px)'; card.style.opacity = '0';
    setTimeout(() => { card.style.transition = 'transform 0.35s, opacity 0.35s'; card.style.transform = ''; card.style.opacity = ''; }, 10);

    startTimer(15);
}

function startTimer(seconds) {
    clearInterval(timerInterval);
    timerLeft = seconds;
    const ring = document.getElementById('timer-ring-fill');
    const numEl = document.getElementById('timer-number');
    const circum = 2 * Math.PI * 34; // r=34 => 213.6
    ring.style.strokeDashoffset = '0';
    ring.classList.remove('urgent');

    timerInterval = setInterval(() => {
        timerLeft--;
        numEl.textContent = timerLeft;
        ring.style.strokeDashoffset = ((1 - timerLeft / seconds) * circum).toString();
        if (timerLeft <= 5) ring.classList.add('urgent');
        if (timerLeft <= 0) {
            clearInterval(timerInterval);
            // Time's up — count as wrong, move on
            quizWrong++;
            showFeedback(false, '⏰ Time Up!');
            setTimeout(() => { hideFeedback(); quizIndex++; renderQuestion(); }, 1000);
        }
    }, 1000);
}

function handleAnswer(chosen, correct, btn) {
    clearInterval(timerInterval);
    // Disable all buttons
    document.querySelectorAll('.answer-btn').forEach(b => b.disabled = true);

    const isCorrect = chosen === correct;
    if (isCorrect) {
        btn.classList.add('correct');
        quizCorrect++;
        document.getElementById('quiz-score-display').textContent = quizCorrect * 20;
        showFeedback(true, '✅ Correct! +20 XP');
    } else {
        btn.classList.add('wrong');
        // Highlight correct answer
        document.querySelectorAll('.answer-btn')[correct].classList.add('correct');
        quizWrong++;
        showFeedback(false, '❌ Wrong!');
    }

    setTimeout(() => {
        hideFeedback();
        quizIndex++;
        renderQuestion();
    }, 1200);
}

function showFeedback(correct, msg) {
    const fb = document.getElementById('answer-feedback');
    const icon = document.getElementById('feedback-icon');
    const text = document.getElementById('feedback-text');
    icon.textContent = correct ? '✅' : '❌';
    text.textContent = msg;
    fb.style.color = correct ? 'var(--green)' : 'var(--red)';
    fb.classList.remove('hidden');
}
function hideFeedback() { document.getElementById('answer-feedback').classList.add('hidden'); }

async function endQuiz() {
    clearInterval(timerInterval);
    const total = quizQuestions.length;

    try {
        const resp = await fetch(`${API}/quiz/submit`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: currentUser.id, topic: currentTopic, correct: quizCorrect, wrong: quizWrong, total })
        });
        const result = await resp.json();

        // Update cached user
        currentUser.xp = result.newXp;
        currentUser.level = result.newLevel;

        navigateTo('results');
        renderResults(result);

        // Trigger confetti if score ≥ 80
        if (result.score >= 80) launchConfetti();

        // Show new badges one by one (delayed)
        if (result.newBadges?.length) {
            setTimeout(() => showBadgeModal(result.newBadges[0].emoji, result.newBadges[0].name), 2000);
        }

    } catch { navigateTo('results'); renderResults({ score: 0, correct: 0, wrong: 0, xpEarned: 0, xpProgress: { pct: 0 } }); }
}

function renderResults(result) {
    const score = result.score || Math.round((quizCorrect / quizQuestions.length) * 100);

    // Trophy + title
    const titles = score === 100 ? ['Perfect Score! 🏆', 'You are unstoppable! 🔥'] :
        score >= 80 ? ['Amazing Work! 🎉', 'You crushed it! Keep going!'] :
            score >= 60 ? ['Good Job! 👍', 'Keep practicing to improve!'] :
                ['Keep Going! 💪', 'Every attempt makes you stronger!'];
    document.getElementById('results-title').textContent = titles[0];
    document.getElementById('results-subtitle').textContent = titles[1];
    document.getElementById('r-correct').textContent = result.correct ?? quizCorrect;
    document.getElementById('r-wrong').textContent = result.wrong ?? quizWrong;
    document.getElementById('r-xp').textContent = result.xpEarned ?? 0;

    // Animate score ring
    const circumference = 2 * Math.PI * 58; // r=58 => 364.4
    const ringEl = document.getElementById('score-ring-fill');
    ringEl.style.stroke = score >= 80 ? 'url(#scoreGrad)' : score >= 60 ? '#f59e0b' : '#ef4444';
    setTimeout(() => {
        ringEl.style.strokeDashoffset = circumference * (1 - score / 100);
        animateCounter('result-score-num', 0, score, 1400);
    }, 400);

    // XP gain bar
    const pct = result.xpProgress?.pct ?? 0;
    document.getElementById('xp-gain-text').textContent = `+${result.xpEarned ?? 0} XP`;
    setTimeout(() => { document.getElementById('xp-gain-bar').style.width = pct + '%'; }, 600);
}

// ══════════════════════════════════════════════════════════════
//  DASHBOARD
// ══════════════════════════════════════════════════════════════
async function loadDashboard() {
    if (!currentUser) return;
    try {
        const [progress, streakData, leaderboard, badges] = await Promise.all([
            fetch(`${API}/progress?uid=${currentUser.id}`).then(r => r.json()),
            fetch(`${API}/user/streak?uid=${currentUser.id}`).then(r => r.json()),
            fetch(`${API}/leaderboard`).then(r => r.json()),
            fetch(`${API}/badges?uid=${currentUser.id}`).then(r => r.json()),
        ]);

        // Circular progress bars (animate after a small delay)
        const circData = [
            { id: 'circ-math', numId: 'circ-math-num', val: progress.Math },
            { id: 'circ-sci', numId: 'circ-sci-num', val: progress.Science },
            { id: 'circ-hist', numId: 'circ-hist-num', val: progress.History },
            { id: 'circ-lang', numId: 'circ-lang-num', val: progress.Language },
        ];
        const circum = 2 * Math.PI * 32; // r=32 => ~201
        circData.forEach(({ id, numId, val }, i) => {
            setTimeout(() => {
                const el = document.getElementById(id);
                el.style.strokeDashoffset = circum * (1 - val / 100);
                document.getElementById(numId).textContent = val + '%';
            }, 200 + i * 100);
        });

        // Streak
        document.getElementById('streak-num-big').textContent = streakData.streak;
        const cal = document.getElementById('streak-calendar');
        cal.innerHTML = '';
        streakData.calendar.forEach(({ date, studied }, i) => {
            const d = document.createElement('div');
            const dt = new Date(date + 'T00:00:00');
            const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
            d.className = 'streak-day' + (studied ? ' done' : '');
            d.textContent = dayNames[dt.getDay()];
            d.title = date;
            d.style.animationDelay = (i * 0.04) + 's';
            cal.appendChild(d);
        });

        // Leaderboard
        const lb = document.getElementById('leaderboard');
        lb.innerHTML = '';
        leaderboard.forEach((row, i) => {
            const isMe = row.user_id === currentUser.id;
            const rankClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
            const el = document.createElement('div');
            el.className = 'lb-row' + (isMe ? ' me' : '');
            el.style.animationDelay = (i * 0.07) + 's';
            el.innerHTML = `
        <span class="lb-rank ${rankClass}">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)}</span>
        <span class="lb-avatar">${row.avatar}</span>
        <div class="lb-info">
          <div class="lb-name">${row.name}${isMe ? ' (You)' : ''}</div>
          <div class="lb-level">Level ${row.level}</div>
        </div>
        <span class="lb-xp">${row.xp.toLocaleString()} XP</span>
      `;
            lb.appendChild(el);
        });

        // Badges
        const bg = document.getElementById('badges-grid');
        bg.innerHTML = '';
        if (!badges.length) {
            bg.innerHTML = '<p style="color:var(--muted);font-size:0.85rem;padding:1rem;grid-column:1/-1">Complete quizzes to earn badges! 🎯</p>';
        } else {
            badges.forEach((b, i) => {
                const el = document.createElement('div');
                el.className = 'badge-card';
                el.style.animationDelay = (i * 0.05) + 's';
                el.innerHTML = `<span class="b-emoji">${b.badge_emoji}</span><span class="b-name">${b.badge_name}</span>`;
                bg.appendChild(el);
            });
        }

    } catch (err) { console.error('loadDashboard error:', err); }
}

// ══════════════════════════════════════════════════════════════
//  PROFILE
// ══════════════════════════════════════════════════════════════
async function loadProfile() {
    if (!currentUser) return;
    try {
        const [userData, badges, tips] = await Promise.all([
            fetch(`${API}/user?uid=${currentUser.id}`).then(r => r.json()),
            fetch(`${API}/badges?uid=${currentUser.id}`).then(r => r.json()),
            fetch(`${API}/tips?uid=${currentUser.id}`).then(r => r.json()),
        ]);

        document.getElementById('profile-name').textContent = userData.name;
        document.getElementById('profile-level').textContent = userData.level;
        document.getElementById('p-streak').textContent = userData.streak;
        document.getElementById('p-xp').textContent = userData.xp.toLocaleString();
        document.getElementById('p-badges').textContent = badges.length;

        // Quiz count (rough: correct attempts via progress)
        const prog = await fetch(`${API}/progress?uid=${currentUser.id}`).then(r => r.json());
        const quizCount = Object.values(prog).reduce((s, v) => s + (v > 0 ? 1 : 0), 0) * 3;
        document.getElementById('p-quizzes').textContent = quizCount;

        // Tips
        const tl = document.getElementById('tips-list');
        tl.innerHTML = tips.map(t => `
      <div class="tip-card">
        <span class="tip-icon">${t.icon}</span>
        <div><strong>${t.title}</strong><p>${t.text}</p></div>
      </div>`).join('');

    } catch (err) { console.error('loadProfile error:', err); }
}

function toggleSetting(id) {
    document.getElementById(id).classList.toggle('active');
}

// ══════════════════════════════════════════════════════════════
//  BADGE MODAL
// ══════════════════════════════════════════════════════════════
function showBadgeModal(emoji, name) {
    document.getElementById('badge-emoji').textContent = emoji;
    document.getElementById('badge-name').textContent = name;
    document.getElementById('badge-modal').classList.remove('hidden');
}
function closeBadgeModal() {
    document.getElementById('badge-modal').classList.add('hidden');
}

// ══════════════════════════════════════════════════════════════
//  CONFETTI
// ══════════════════════════════════════════════════════════════
function launchConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#6c63ff', '#ec4899', '#06b6d4', '#f59e0b', '#22c55e', '#f97316'];
    const particles = Array.from({ length: 160 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height - canvas.height,
        w: Math.random() * 10 + 6,
        h: Math.random() * 6 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        vx: (Math.random() - 0.5) * 3,
        vy: Math.random() * 4 + 2,
        angle: Math.random() * 360,
        spin: (Math.random() - 0.5) * 8,
        opacity: 1,
    }));

    let frame = 0;
    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
            p.x += p.vx; p.y += p.vy; p.angle += p.spin;
            if (frame > 90) p.opacity -= 0.015;
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.opacity);
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle * Math.PI / 180);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
        });
        frame++;
        if (frame < 180) requestAnimationFrame(draw);
        else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    draw();
}

// ══════════════════════════════════════════════════════════════
//  TOAST
// ══════════════════════════════════════════════════════════════
let toastTimeout;
function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => t.classList.remove('show'), 3000);
}

// ══════════════════════════════════════════════════════════════
//  UTILITY: Animated counter
// ══════════════════════════════════════════════════════════════
function animateCounter(id, from, to, duration) {
    const el = document.getElementById(id);
    const start = performance.now();
    function step(now) {
        const t = Math.min((now - start) / duration, 1);
        el.textContent = Math.round(from + (to - from) * easeOut(t));
        if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

// ══════════════════════════════════════════════════════════════
//  INIT – Check session, show auth or home
// ══════════════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
    const saved = sessionStorage.getItem('sq_user');
    if (saved) {
        try {
            currentUser = JSON.parse(saved);
            document.getElementById('auth-overlay').classList.add('hidden');
            navigateTo('home');
        } catch { /* bad session, show auth */ }
    }
    // Auth overlay is already visible by default in HTML
});
