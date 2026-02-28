const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ══════════════════════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════════════════════
function xpToLevel(xp) { return Math.floor(1 + xp / 400); }
function xpProgress(xp) {
    const level = xpToLevel(xp);
    const base = (level - 1) * 400;
    const next = level * 400;
    const pct = Math.round(((xp - base) / (next - base)) * 100);
    return { level, base, next, pct };
}
function getUser(userId) {
    return db.prepare('SELECT * FROM auth_users WHERE id = ?').get(userId);
}
function sanitize(user) {
    const { password, ...safe } = user;
    return safe;
}

// ══════════════════════════════════════════════════════════════
//  AUTH ROUTES
// ══════════════════════════════════════════════════════════════

// POST /api/auth/register
app.post('/api/auth/register', (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
        return res.status(400).json({ error: 'Name, email and password are required.' });
    if (password.length < 6)
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });

    const existing = db.prepare('SELECT id FROM auth_users WHERE email = ?').get(email.toLowerCase());
    if (existing)
        return res.status(409).json({ error: 'An account with this email already exists.' });

    const hashed = bcrypt.hashSync(password, 10);
    const result = db.prepare(
        'INSERT INTO auth_users (name, email, password, level, xp, streak) VALUES (?, ?, ?, 1, 0, 0)'
    ).run(name.trim(), email.toLowerCase(), hashed);

    const userId = result.lastInsertRowid;

    // Add to leaderboard cache
    db.prepare('INSERT OR REPLACE INTO leaderboard_cache (user_id, name, level, xp, avatar) VALUES (?,?,1,0,?)')
        .run(userId, name.trim(), '🧑‍🎓');

    const user = getUser(userId);
    const prog = xpProgress(user.xp);
    res.status(201).json({ userId, user: sanitize(user), xpProgress: prog });
});

// POST /api/auth/login
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password)
        return res.status(400).json({ error: 'Email and password are required.' });

    const user = db.prepare('SELECT * FROM auth_users WHERE email = ?').get(email.toLowerCase());
    if (!user)
        return res.status(401).json({ error: 'No account found with that email.' });

    const valid = bcrypt.compareSync(password, user.password);
    if (!valid)
        return res.status(401).json({ error: 'Incorrect password.' });

    const prog = xpProgress(user.xp);
    res.json({ userId: user.id, user: sanitize(user), xpProgress: prog });
});

// ══════════════════════════════════════════════════════════════
//  USER ROUTES  (userId passed as query param ?uid=)
// ══════════════════════════════════════════════════════════════

app.get('/api/user', (req, res) => {
    const uid = parseInt(req.query.uid);
    if (!uid) return res.status(400).json({ error: 'uid required' });
    const user = getUser(uid);
    if (!user) return res.status(404).json({ error: 'Not found' });
    const prog = xpProgress(user.xp);
    res.json({ ...sanitize(user), ...prog });
});

app.get('/api/user/streak', (req, res) => {
    const uid = parseInt(req.query.uid);
    if (!uid) return res.status(400).json({ error: 'uid required' });
    const user = db.prepare('SELECT streak, last_study FROM auth_users WHERE id = ?').get(uid);

    const rows = db.prepare(`
    SELECT DATE(played_at) as d FROM quiz_results
    WHERE user_id = ? AND played_at >= date('now', '-13 days')
    GROUP BY d ORDER BY d
  `).all(uid);
    const studiedDays = new Set(rows.map(r => r.d));

    const calendar = [];
    for (let i = 13; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().split('T')[0];
        calendar.push({ date: ds, studied: studiedDays.has(ds) });
    }
    res.json({ streak: user.streak, last_study: user.last_study, calendar });
});

// ══════════════════════════════════════════════════════════════
//  QUIZ ROUTES
// ══════════════════════════════════════════════════════════════

app.get('/api/quiz/:topic', (req, res) => {
    const { topic } = req.params;
    const rows = db.prepare('SELECT * FROM quiz_questions WHERE topic = ? ORDER BY RANDOM() LIMIT 5').all(topic);
    if (!rows.length) return res.status(404).json({ error: 'Topic not found' });
    res.json({ topic, questions: rows.map(r => ({ id: r.id, question: r.question, options: JSON.parse(r.options), answer: r.answer })) });
});

app.post('/api/quiz/submit', (req, res) => {
    const { uid, topic, correct, wrong, total } = req.body;
    if (!uid || !topic || correct === undefined)
        return res.status(400).json({ error: 'uid, topic, correct, wrong, total required' });

    const score = Math.round((correct / total) * 100);
    const xpEarned = correct * 20 + (score === 100 ? 50 : 0);

    db.prepare('INSERT INTO quiz_results (user_id,topic,score,correct,wrong,xp_earned) VALUES (?,?,?,?,?,?)')
        .run(uid, topic, score, correct, wrong, xpEarned);

    const user = getUser(uid);
    const newXp = user.xp + xpEarned;
    const newLvl = xpToLevel(newXp);
    const leveledUp = newLvl > user.level;
    const today = new Date().toISOString().split('T')[0];

    // Update streak
    let newStreak = 1;
    if (user.last_study) {
        const lastDate = new Date(user.last_study);
        const diffDays = Math.floor((new Date(today) - lastDate) / 86400000);
        if (diffDays === 0) newStreak = user.streak;
        else if (diffDays === 1) newStreak = user.streak + 1;
        else newStreak = 1;
    }

    db.prepare('UPDATE auth_users SET xp=?, level=?, last_study=?, streak=? WHERE id=?')
        .run(newXp, newLvl, today, newStreak, uid);

    // Update leaderboard cache
    db.prepare('UPDATE leaderboard_cache SET xp=?, level=? WHERE user_id=?').run(newXp, newLvl, uid);

    // Badge check
    const newBadges = [];
    const existing = new Set(db.prepare('SELECT badge_key FROM badges WHERE user_id=?').all(uid).map(b => b.badge_key));
    const ins = db.prepare('INSERT INTO badges (user_id,badge_key,badge_name,badge_emoji) VALUES (?,?,?,?)');

    const total_results = db.prepare('SELECT COUNT(*) as c FROM quiz_results WHERE user_id=?').get(uid);
    if (total_results.c === 1 && !existing.has('first_quiz')) { ins.run(uid, 'first_quiz', 'First Quiz!', '🎯'); newBadges.push({ emoji: '🎯', name: 'First Quiz!' }); }
    if (score === 100 && !existing.has('perfect_score')) { ins.run(uid, 'perfect_score', 'Perfect Score!', '💯'); newBadges.push({ emoji: '💯', name: 'Perfect Score!' }); }
    if (topic === 'Math' && score >= 80 && !existing.has('math_master')) { ins.run(uid, 'math_master', 'Math Wizard', '🔢'); newBadges.push({ emoji: '🔢', name: 'Math Wizard' }); }
    if (topic === 'Science' && score >= 80 && !existing.has('science_star')) { ins.run(uid, 'science_star', 'Science Star', '🔬'); newBadges.push({ emoji: '🔬', name: 'Science Star' }); }
    if (topic === 'History' && score >= 80 && !existing.has('history_buff')) { ins.run(uid, 'history_buff', 'History Buff', '📜'); newBadges.push({ emoji: '📜', name: 'History Buff' }); }
    if (topic === 'Language' && score >= 80 && !existing.has('wordsmith')) { ins.run(uid, 'wordsmith', 'Wordsmith', '💬'); newBadges.push({ emoji: '💬', name: 'Wordsmith' }); }
    if (newStreak >= 7 && !existing.has('streak_7')) { ins.run(uid, 'streak_7', '7-Day Streak!', '🔥'); newBadges.push({ emoji: '🔥', name: '7-Day Streak!' }); }

    const prog = xpProgress(newXp);
    res.json({ score, correct, wrong, xpEarned, newXp, newLevel: newLvl, leveledUp, streak: newStreak, xpProgress: prog, newBadges });
});

// ══════════════════════════════════════════════════════════════
//  PROGRESS / BADGES / LEADERBOARD / TIPS
// ══════════════════════════════════════════════════════════════

app.get('/api/progress', (req, res) => {
    const uid = parseInt(req.query.uid);
    const topics = ['Math', 'Science', 'History', 'Language'];
    const result = {};
    for (const t of topics) {
        const row = db.prepare(`SELECT AVG(score) as avg FROM (SELECT score FROM quiz_results WHERE user_id=? AND topic=? ORDER BY played_at DESC LIMIT 5)`).get(uid, t);
        result[t] = Math.round(row.avg || 0);
    }
    res.json(result);
});

app.get('/api/badges', (req, res) => {
    const uid = parseInt(req.query.uid);
    res.json(db.prepare('SELECT * FROM badges WHERE user_id=? ORDER BY earned_at DESC').all(uid));
});

app.get('/api/leaderboard', (req, res) => {
    const rows = db.prepare('SELECT * FROM leaderboard_cache ORDER BY xp DESC LIMIT 10').all();
    res.json(rows);
});

app.get('/api/tips', (req, res) => {
    const uid = parseInt(req.query.uid);
    const topics = ['Math', 'Science', 'History', 'Language'];
    const weak = [];
    for (const t of topics) {
        const row = db.prepare('SELECT AVG(score) as avg FROM quiz_results WHERE user_id=? AND topic=?').get(uid, t);
        if ((row.avg || 0) < 70) weak.push({ topic: t, avg: Math.round(row.avg || 0) });
    }
    weak.sort((a, b) => a.avg - b.avg);
    const user = getUser(uid);
    const prog = xpProgress(user.xp);
    const tips = [
        { icon: '⏰', title: 'Best Study Time', text: 'You perform best during morning sessions. Try an 8–10 AM slot!' },
        weak.length > 0
            ? { icon: '🎯', title: 'Weak Area', text: `${weak[0].topic} needs attention (avg ${weak[0].avg}%). Practice daily!` }
            : { icon: '🎯', title: 'Well Balanced!', text: 'Great performance across all subjects. Keep it up!' },
        { icon: '🚀', title: 'Next Goal', text: `${prog.next - user.xp} more XP to reach Level ${user.level + 1}!` },
        { icon: '💡', title: 'Study Tip', text: 'Spaced repetition: review 1 day, 3 days, and 1 week later for best retention.' },
    ];
    res.json(tips);
});

app.listen(PORT, () => {
    console.log(`\n🚀 StudyQuest running at http://localhost:${PORT}\n`);
});
