CREATE TABLE shops (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  qr_code TEXT NOT NULL UNIQUE,         -- printed on the poster, so it must never change
  upload_token TEXT NOT NULL UNIQUE,    -- the shop's private upload link
  type TEXT NOT NULL CHECK (type IN ('retail', 'hospital')),
  name TEXT NOT NULL,
  licence_holder TEXT NOT NULL DEFAULT '',
  holder_address TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',       -- shown to the public
  whatsapp TEXT NOT NULL DEFAULT '',    -- for reminders only, never shown
  timings TEXT NOT NULL DEFAULT '',
  show_qty INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live')),
  saved_columns TEXT,                   -- column names chosen last time, as JSON
  created_at TEXT NOT NULL
);
CREATE TABLE licences (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  form TEXT NOT NULL,
  number TEXT NOT NULL,
  valid_to TEXT NOT NULL
);
CREATE INDEX licences_shop ON licences(shop_id);
CREATE TABLE pharmacists (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  reg_no TEXT NOT NULL,
  photo BLOB,
  photo_type TEXT,
  consent_at TEXT
);
CREATE INDEX pharmacists_shop ON pharmacists(shop_id);
-- One row per upload. The whole list is one JSON value, so an update either happens fully or not at all.
CREATE TABLE stock_uploads (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  items TEXT NOT NULL,
  item_count INTEGER NOT NULL,
  missing_prices INTEGER NOT NULL,
  source TEXT NOT NULL,
  uploaded_by TEXT NOT NULL CHECK (uploaded_by IN ('shop', 'admin')),
  created_at TEXT NOT NULL
);
CREATE INDEX stock_shop ON stock_uploads(shop_id, created_at DESC);
CREATE TABLE login_attempts (ip TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX login_ip ON login_attempts(ip, at);
