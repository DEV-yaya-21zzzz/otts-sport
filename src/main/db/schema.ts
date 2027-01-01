export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- All money values are whole Algerian dinars (DZD). Times are UTC ISO-8601.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','reception')),
  pin_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,            -- Random Code128 value (never sequential)
  full_name TEXT NOT NULL,
  phone TEXT,
  photo_path TEXT,
  loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
  credit_balance INTEGER NOT NULL DEFAULT 0 CHECK (credit_balance >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  archived INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  sessions INTEGER CHECK (sessions > 0),              -- NULL = unlimited
  validity_days INTEGER NOT NULL CHECK (validity_days > 0),
  max_sessions_per_day INTEGER CHECK (max_sessions_per_day > 0), -- NULL = unlimited/day
  expire_unused INTEGER NOT NULL DEFAULT 1,           -- 1 = unused expire at ends_on
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  member_id INTEGER REFERENCES members(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  subtotal INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  points_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (points_redeemed >= 0),
  points_earned INTEGER NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
  total INTEGER NOT NULL CHECK (total >= 0),
  paid_amount INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  credit_amount INTEGER NOT NULL DEFAULT 0 CHECK (credit_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash','credit','mixed')),
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','void')),
  voided_by INTEGER REFERENCES users(id),
  void_reason TEXT,
  voided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Price, sessions, and daily limits are copied from the plan so editing a plan never alters old sales.
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id),
  plan_id INTEGER NOT NULL REFERENCES plans(id),
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  sessions_total INTEGER,
  max_sessions_per_day INTEGER,
  price_paid INTEGER NOT NULL,
  starts_on TEXT NOT NULL,
  ends_on TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled'))
);

-- Entry-only visits. Remaining sessions = sessions_total - non-void visits.
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members(id),
  subscription_id INTEGER NOT NULL REFERENCES subscriptions(id),
  checked_in_at TEXT NOT NULL DEFAULT (datetime('now')),
  voided INTEGER NOT NULL DEFAULT 0,
  voided_by INTEGER REFERENCES users(id),
  void_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_visits_member ON visits(member_id, checked_in_at);
CREATE INDEX IF NOT EXISTS idx_visits_sub ON visits(subscription_id);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  barcode TEXT UNIQUE,
  sale_price INTEGER NOT NULL CHECK (sale_price >= 0),
  cost_price INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  product_id INTEGER REFERENCES products(id), -- NULL for a subscription line
  label TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL
);

-- Current stock = SUM(qty) per product.
CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL,                 -- + purchase, - sale
  reason TEXT NOT NULL CHECK (reason IN ('purchase','sale','adjust','void')),
  invoice_id INTEGER REFERENCES invoices(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_stock_product ON stock_moves(product_id);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
