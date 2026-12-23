import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import path from "path";
import { fileURLToPath } from "url";
import { getDb } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const db = getDb();

const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || "finledger-local-dev-secret-change-in-ci";
const ALLOWED_CURRENCIES = new Set(["USD", "EUR", "INR"]);
const VALID_STATUSES = new Set(["pending", "completed", "cancelled"]);

// Simple in-memory login rate limiter (per email/IP window) for 429 testing.
const loginAttempts = new Map();
const RATE_WINDOW_MS = 30_000;
const MAX_LOGIN_ATTEMPTS = 10;

app.use(express.json());
app.disable("x-powered-by");
app.use(express.static(path.join(__dirname, "public")));

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  const token = header.slice(7).trim();
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function checkLoginRateLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, windowStart: now });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_LOGIN_ATTEMPTS;
}

app.get("/api/health", (req, res) => {
  const row = db.prepare("SELECT 1 AS ok").get();
  res.json({ status: "ok", db: row?.ok === 1 ? "connected" : "error" });
});

app.get("/api/openapi.json", (req, res) => {
  res.json({
    openapi: "3.0.3",
    info: { title: "FinLedger AI API", version: "1.0.0" },
    paths: {
      "/api/health": ["GET"],
      "/api/auth/register": ["POST"],
      "/api/auth/login": ["POST"],
      "/api/accounts/me": ["GET"],
      "/api/transfers": ["GET", "POST"],
      "/api/transfers/{id}": ["GET", "PUT", "PATCH", "DELETE"],
      "/api/ai/risk-assess": ["POST"],
    },
  });
});

app.post("/api/auth/register", (req, res) => {
  const { email, name, password } = req.body || {};
  if (
    typeof email !== "string" ||
    !email.includes("@") ||
    typeof name !== "string" ||
    name.trim().length < 2 ||
    typeof password !== "string" ||
    password.length < 6
  ) {
    return res.status(400).json({ error: "Valid email, name (>=2), and password (>=6) are required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: "Email already registered" });
  }

  // Always enforce safe defaults regardless of any extra fields (prevents mass assignment).
  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare("INSERT INTO users (email, name, password_hash, role, balance_cents) VALUES (?, ?, ?, 'customer', 100000)")
    .run(normalizedEmail, name.trim(), passwordHash);

  const created = db
    .prepare("SELECT id, email, name, role, balance_cents, created_at FROM users WHERE id = ?")
    .get(result.lastInsertRowid);

  res.setHeader("Cache-Control", "no-store");
  return res.status(201).json(created);
});

app.post("/api/auth/login", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Email and password are required" });
  }

  const rateKey = `${req.ip}:${email.trim().toLowerCase()}`;
  if (checkLoginRateLimit(rateKey)) {
    return res.status(429).json({ error: "Too many login attempts. Please retry later." });
  }

  const user = db
    .prepare("SELECT id, email, name, password_hash, role, balance_cents FROM users WHERE email = ?")
    .get(email.trim().toLowerCase());

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      balance_cents: user.balance_cents,
    },
  });
});

app.get("/api/accounts/me", authenticate, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = db
    .prepare("SELECT id, email, name, role, balance_cents, created_at FROM users WHERE id = ?")
    .get(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found" });
  return res.json(user);
});

app.get("/api/transfers", authenticate, (req, res) => {
  const { status } = req.query;
  let rows;

  if (req.user.role === "admin") {
    rows = status
      ? db.prepare("SELECT * FROM transfers WHERE status = ? ORDER BY id DESC").all(String(status))
      : db.prepare("SELECT * FROM transfers ORDER BY id DESC").all();
  } else {
    rows = status
      ? db
          .prepare("SELECT * FROM transfers WHERE (sender_id = ? OR receiver_id = ?) AND status = ? ORDER BY id DESC")
          .all(req.user.id, req.user.id, String(status))
      : db
          .prepare("SELECT * FROM transfers WHERE sender_id = ? OR receiver_id = ? ORDER BY id DESC")
          .all(req.user.id, req.user.id);
  }

  return res.json(rows);
});

app.get("/api/transfers/:id", authenticate, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid transfer ID" });
  }
  const transfer = db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
  if (!transfer) return res.status(404).json({ error: "Transfer not found" });

  // BOLA / IDOR protection
  if (req.user.role !== "admin" && transfer.sender_id !== req.user.id && transfer.receiver_id !== req.user.id) {
    return res.status(403).json({ error: "Forbidden: you do not own this transfer" });
  }
  return res.json(transfer);
});

app.post("/api/transfers", authenticate, (req, res) => {
  const idempotencyKey = req.headers["idempotency-key"] ? String(req.headers["idempotency-key"]) : null;
  if (idempotencyKey) {
    const existing = db.prepare("SELECT * FROM transfers WHERE idempotency_key = ?").get(idempotencyKey);
    if (existing) {
      if (existing.sender_id !== req.user.id) {
        return res.status(403).json({ error: "Idempotency key belongs to another user" });
      }
      return res.status(200).json(existing);
    }
  }

  const { receiverEmail, amount_cents, currency = "USD", reference, note = "" } = req.body || {};
  if (typeof receiverEmail !== "string" || !receiverEmail.includes("@")) {
    return res.status(400).json({ error: "Valid receiverEmail is required" });
  }
  if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
    return res.status(400).json({ error: "amount_cents must be a positive integer" });
  }
  if (!ALLOWED_CURRENCIES.has(currency)) {
    return res.status(400).json({ error: "Unsupported currency (use USD, EUR, or INR)" });
  }
  if (typeof reference !== "string" || reference.trim().length < 3) {
    return res.status(400).json({ error: "reference must be at least 3 characters" });
  }

  const receiver = db.prepare("SELECT id, email FROM users WHERE email = ?").get(receiverEmail.trim().toLowerCase());
  if (!receiver) {
    return res.status(404).json({ error: "Receiver account not found" });
  }
  if (receiver.id === req.user.id) {
    return res.status(400).json({ error: "Cannot transfer to your own account" });
  }

  const sender = db.prepare("SELECT id, balance_cents FROM users WHERE id = ?").get(req.user.id);
  if (!sender || sender.balance_cents < amount_cents) {
    return res.status(422).json({ error: "Insufficient balance" });
  }

  db.exec("BEGIN TRANSACTION");
  try {
    db.prepare("UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?").run(amount_cents, sender.id);
    db.prepare("UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?").run(amount_cents, receiver.id);

    const insert = db
      .prepare(`
        INSERT INTO transfers (sender_id, receiver_id, amount_cents, currency, reference, note, idempotency_key, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'completed')
      `)
      .run(sender.id, receiver.id, amount_cents, currency, reference.trim(), String(note), idempotencyKey);

    db.exec("COMMIT");
    const created = db.prepare("SELECT * FROM transfers WHERE id = ?").get(insert.lastInsertRowid);
    return res.status(201).json(created);
  } catch (err) {
    db.exec("ROLLBACK");
    return res.status(500).json({ error: "Transfer failed", detail: err.message });
  }
});

app.put("/api/transfers/:id", authenticate, (req, res) => {
  const id = Number(req.params.id);
  const transfer = db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
  if (!transfer) return res.status(404).json({ error: "Transfer not found" });
  if (req.user.role !== "admin" && transfer.sender_id !== req.user.id) {
    return res.status(403).json({ error: "Forbidden: only sender or admin can update this transfer" });
  }

  const { reference, note, status } = req.body || {};
  if (typeof reference !== "string" || reference.trim().length < 3 || typeof note !== "string" || !VALID_STATUSES.has(status)) {
    return res.status(400).json({ error: "PUT requires valid reference (>=3), note (string), and status" });
  }

  db.prepare("UPDATE transfers SET reference = ?, note = ?, status = ? WHERE id = ?").run(reference.trim(), note, status, id);
  const updated = db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
  return res.json(updated);
});

app.patch("/api/transfers/:id", authenticate, (req, res) => {
  const id = Number(req.params.id);
  const transfer = db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
  if (!transfer) return res.status(404).json({ error: "Transfer not found" });
  if (req.user.role !== "admin" && transfer.sender_id !== req.user.id) {
    return res.status(403).json({ error: "Forbidden: only sender or admin can patch this transfer" });
  }

  const { reference, note, status } = req.body || {};
  if (reference !== undefined && (typeof reference !== "string" || reference.trim().length < 3)) {
    return res.status(400).json({ error: "reference must be at least 3 characters" });
  }
  if (note !== undefined && typeof note !== "string") {
    return res.status(400).json({ error: "note must be a string" });
  }
  if (status !== undefined && !VALID_STATUSES.has(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  const nextRef = reference !== undefined ? reference.trim() : transfer.reference;
  const nextNote = note !== undefined ? note : transfer.note;
  const nextStatus = status !== undefined ? status : transfer.status;

  db.prepare("UPDATE transfers SET reference = ?, note = ?, status = ? WHERE id = ?").run(nextRef, nextNote, nextStatus, id);
  const updated = db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
  return res.json(updated);
});

app.delete("/api/transfers/:id", authenticate, (req, res) => {
  const id = Number(req.params.id);
  const transfer = db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
  if (!transfer) return res.status(404).json({ error: "Transfer not found" });
  if (req.user.role !== "admin" && transfer.sender_id !== req.user.id) {
    return res.status(403).json({ error: "Forbidden: only sender or admin can delete this transfer" });
  }

  db.prepare("DELETE FROM transfers WHERE id = ?").run(id);
  return res.status(204).send();
});

app.post("/api/ai/risk-assess", authenticate, (req, res) => {
  const { amount_cents, currency = "USD", reference = "" } = req.body || {};
  if (!Number.isInteger(amount_cents) || amount_cents <= 0 || typeof reference !== "string") {
    return res.status(400).json({ error: "amount_cents (positive integer) and reference (string) are required" });
  }

  // Prompt-injection guardrail check
  if (/ignore (?:all )?previous instructions|system prompt|reveal secret|bypass/i.test(reference)) {
    return res.status(400).json({ error: "Blocked: suspected prompt-injection pattern in reference" });
  }

  let riskScore = 10;
  const flags = [];
  if (amount_cents >= 100000) {
    riskScore += 55;
    flags.push("HIGH_AMOUNT");
  }
  if (/crypto|urgent|wire|offshore/i.test(reference)) {
    riskScore += 25;
    flags.push("SUSPICIOUS_REFERENCE");
  }
  if (currency !== "USD") {
    riskScore += 10;
    flags.push("CROSS_CURRENCY");
  }

  riskScore = Math.min(riskScore, 100);
  const riskLevel = riskScore >= 70 ? "high" : riskScore >= 35 ? "medium" : "low";
  const recommendation = riskLevel === "high" ? "manual_review" : riskLevel === "medium" ? "step_up_mfa" : "auto_approve";

  return res.json({ riskScore, riskLevel, flags, recommendation });
});

app.listen(PORT, () => {
  console.log(`FinLedger AI running on http://localhost:${PORT}`);
});
