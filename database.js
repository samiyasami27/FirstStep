const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'studyquest.db'));
db.pragma('journal_mode = WAL');

// ─── Create Tables ────────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS auth_users (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT    NOT NULL,
    email        TEXT    NOT NULL UNIQUE,
    password     TEXT    NOT NULL,
    level        INTEGER NOT NULL DEFAULT 1,
    xp           INTEGER NOT NULL DEFAULT 0,
    streak       INTEGER NOT NULL DEFAULT 0,
    last_study   TEXT,
    created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS quiz_questions (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    topic    TEXT    NOT NULL,
    question TEXT    NOT NULL,
    options  TEXT    NOT NULL,
    answer   INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS quiz_results (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    topic      TEXT    NOT NULL,
    score      INTEGER NOT NULL,
    correct    INTEGER NOT NULL,
    wrong      INTEGER NOT NULL,
    xp_earned  INTEGER NOT NULL,
    played_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS badges (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    badge_key   TEXT    NOT NULL,
    badge_name  TEXT    NOT NULL,
    badge_emoji TEXT    NOT NULL,
    earned_at   TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS leaderboard_cache (
    user_id  INTEGER PRIMARY KEY,
    name     TEXT    NOT NULL,
    level    INTEGER NOT NULL DEFAULT 1,
    xp       INTEGER NOT NULL DEFAULT 0,
    avatar   TEXT    NOT NULL DEFAULT '🧑'
  );
`);

// ─── Seed Quiz Questions (only once) ──────────────────────────────────────────
const qCount = db.prepare('SELECT COUNT(*) as c FROM quiz_questions').get();
if (qCount.c === 0) {
    const questions = [
        // Math
        { topic: 'Math', question: 'What is 12 × 9?', options: ['98', '108', '102', '99'], answer: 1 },
        { topic: 'Math', question: 'What is the square root of 144?', options: ['11', '13', '12', '14'], answer: 2 },
        { topic: 'Math', question: 'Solve: 3x + 7 = 22', options: ['x=4', 'x=5', 'x=6', 'x=3'], answer: 1 },
        { topic: 'Math', question: 'What is 25% of 200?', options: ['40', '50', '45', '55'], answer: 1 },
        { topic: 'Math', question: 'What is the value of π to 2 decimal places?', options: ['3.12', '3.14', '3.16', '3.18'], answer: 1 },
        { topic: 'Math', question: 'What is 2³ + 4²?', options: ['22', '24', '26', '28'], answer: 1 },
        // Science
        { topic: 'Science', question: 'What is the chemical symbol for Gold?', options: ['Go', 'Gd', 'Au', 'Ag'], answer: 2 },
        { topic: 'Science', question: 'How many bones in the adult human body?', options: ['196', '206', '216', '226'], answer: 1 },
        { topic: 'Science', question: 'What planet is the Red Planet?', options: ['Venus', 'Jupiter', 'Saturn', 'Mars'], answer: 3 },
        { topic: 'Science', question: 'Speed of light (km/s)?', options: ['200,000', '300,000', '400,000', '500,000'], answer: 1 },
        { topic: 'Science', question: 'What gas do plants absorb?', options: ['Oxygen', 'Carbon Dioxide', 'Nitrogen', 'Hydrogen'], answer: 1 },
        { topic: 'Science', question: 'What is the powerhouse of the cell?', options: ['Nucleus', 'Ribosome', 'Mitochondria', 'Chloroplast'], answer: 2 },
        // History
        { topic: 'History', question: 'In which year did World War II end?', options: ['1943', '1944', '1945', '1946'], answer: 2 },
        { topic: 'History', question: 'Who was the first US President?', options: ['Abraham Lincoln', 'Thomas Jefferson', 'George Washington', 'John Adams'], answer: 2 },
        { topic: 'History', question: 'The Great Wall was mainly built during which dynasty?', options: ['Tang', 'Song', 'Ming', 'Qin'], answer: 2 },
        { topic: 'History', question: 'Who painted the Mona Lisa?', options: ['Michelangelo', 'Raphael', 'Leonardo da Vinci', 'Donatello'], answer: 2 },
        { topic: 'History', question: 'Humans first landed on the Moon in?', options: ['1965', '1967', '1969', '1971'], answer: 2 },
        { topic: 'History', question: 'Which empire built the Colosseum?', options: ['Greek', 'Roman', 'Ottoman', 'Byzantine'], answer: 1 },
        // Language
        { topic: 'Language', question: 'Synonym for "happy"?', options: ['Sad', 'Joyful', 'Angry', 'Tired'], answer: 1 },
        { topic: 'Language', question: 'Identify the verb: "The cat quickly jumped."', options: ['cat', 'quickly', 'jumped', 'The'], answer: 2 },
        { topic: 'Language', question: 'Antonym for "ancient"?', options: ['Old', 'Vintage', 'Modern', 'Historical'], answer: 2 },
        { topic: 'Language', question: 'Which is a metaphor?', options: ['She runs fast', 'Time is money', 'He is very tall', 'The sun is round'], answer: 1 },
        { topic: 'Language', question: 'What does "benevolent" mean?', options: ['Cruel', 'Indifferent', 'Well-meaning', 'Angry'], answer: 2 },
        { topic: 'Language', question: 'What is the plural of "criterion"?', options: ['Criterions', 'Criterias', 'Criteria', 'Criterium'], answer: 2 },
    ];
    const insertQ = db.prepare('INSERT INTO quiz_questions (topic,question,options,answer) VALUES (?,?,?,?)');
    for (const q of questions) insertQ.run(q.topic, q.question, JSON.stringify(q.options), q.answer);
}

module.exports = db;
