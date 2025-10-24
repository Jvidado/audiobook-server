const express = require("express");
const dotenv = require("dotenv");
dotenv.config();
const fetch = require("node-fetch");
const sqlite3 = require("sqlite3");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const path = require("path");
const fs = require("fs");

const app = express();
const db = new sqlite3.Database("database.sqlite");

// Middleware
app.use(cors());
app.use(express.json());

// --- CREATE TABLES ---
db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER,
    bookId TEXT,
    position REAL,
    UNIQUE(userId, bookId)
  )
`);

// --- AUTH MIDDLEWARE ---
function auth(req, res, next) {
  const header = req.headers.authorization;
  const token = header && header.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Missing token" });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "Invalid token" });
    req.user = user;
    next();
  });
}

// --- USER ROUTES ---
// REGISTER
app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Missing fields" });

  const hash = await bcrypt.hash(password, 10);
  db.run(
    "INSERT INTO users (username, password) VALUES (?, ?)",
    [username, hash],
    (err) => {
      if (err) return res.status(400).json({ error: "Username taken" });
      res.json({ success: true });
    }
  );
});

// LOGIN
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  db.get("SELECT * FROM users WHERE username = ?", [username], async (err, user) => {
    if (!user) return res.status(401).json({ error: "Invalid credentials" });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });
    res.json({ token });
  });
});

// PROFILE (example protected route)
app.get("/api/profile", auth, (req, res) => {
  res.json({ message: `Hello ${req.user.username}` });
});

// --- AUDIOBOOK ROUTES ---
// Serve audiobooks folder
app.use("/audiobooks", express.static(path.join(__dirname, "../audiobooks")));

// List all audiobooks
app.get("/api/audiobooks", auth, (req, res) => {
  const dir = path.join(__dirname, "../audiobooks");
  fs.readdir(dir, (err, files) => {
    if (err) return res.status(500).json({ error: "Cannot read folder" });

    const list = files
      .filter((f) => f.endsWith(".mp3") || f.endsWith(".m4b"))
      .map((f, i) => ({
        id: i + 1,
        title: path.parse(f).name,
        file: `/audiobooks/${f}`,
      }));

    res.json(list);
  });
});

// --- PROGRESS ROUTES ---
// Save playback progress
app.post("/api/progress", auth, (req, res) => {
  const { bookId, position } = req.body;
  const userId = req.user.id;

  if (!bookId || position === undefined) {
    return res.status(400).json({ error: "Missing bookId or position" });
  }

  db.run(
    `INSERT INTO progress (userId, bookId, position)
     VALUES (?, ?, ?)
     ON CONFLICT(userId, bookId)
     DO UPDATE SET position=excluded.position`,
    [userId, bookId, position],
    function (err) {
      if (err) return res.status(500).json({ error: "Failed to save progress" });
      res.json({ success: true });
    }
  );
});

// Get saved progress
app.get("/api/progress/:bookId", auth, (req, res) => {
  const userId = req.user.id;
  const bookId = req.params.bookId;

  db.get(
    "SELECT position FROM progress WHERE userId=? AND bookId=?",
    [userId, bookId],
    (err, row) => {
      if (err) return res.status(500).json({ error: "Failed to get progress" });
      res.json({ position: row ? row.position : 0 });
    }
  );
});

// --- START SERVER ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Backend running on http://localhost:${PORT}`));

// /api/search?q=bookname
app.get("/api/search", auth, async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: "Missing query" });

  try {
    // 1337x and Pirate Bay both use category 3030 for audiobooks
    const categories = "3030";

    const url = `${process.env.JACKETT_URL}/api/v2.0/indexers/all/results?apikey=${process.env.JACKETT_API_KEY}&Query=${encodeURIComponent(q)}&Category=${categories}&Limit=20`;

    const response = await fetch(url);
    const data = await response.json();

    // Map results to a simpler format
    const results = data.Results.map(r => ({
      title: r.Title,
      size: r.Size,
      seeders: r.Seeders,
      leechers: r.Leechers,
      magnet: r.MagnetUri
    }));

    res.json(results);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to search Jackett" });
  }
});
