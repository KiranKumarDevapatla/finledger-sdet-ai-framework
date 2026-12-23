import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, "finledger.db");

let dbInstance;

/**
 * Returns a singleton SQLite connection and initializes tables + seed users.
 */
export function getDb(dbPath = process.env.DB_PATH || defaultDbPath) {
  if (dbInstance) return dbInstance;

  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      balance_cents INTEGER NOT NULL DEFAULT 100000,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      reference TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (sender_id) REFERENCES users(id),
      FOREIGN KEY (receiver_id) REFERENCES users(id)
    );
  `);

  seedUsers(dbInstance);
  return dbInstance;
}

function seedUsers(db) {
  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count > 0) return;

  const insert = db.prepare(`
    INSERT INTO users (email, name, password_hash, role, balance_cents)
    VALUES (?, ?, ?, ?, ?)
  `);

  insert.run(
    "admin@finledger.test",
    "Admin User",
    bcrypt.hashSync("Admin@123", 10),
    "admin",
    500000
  );
  insert.run(
    "alice@finledger.test",
    "Alice Customer",
    bcrypt.hashSync("Alice@123", 10),
    "customer",
    200000
  );
  insert.run(
    "bob@finledger.test",
    "Bob Customer",
    bcrypt.hashSync("Bob@123", 10),
    "customer",
    150000
  );
}
