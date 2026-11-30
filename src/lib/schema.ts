export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS artists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  stage_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  bio TEXT DEFAULT '',
  country TEXT DEFAULT 'Indonesia',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'artist')),
  artist_id INTEGER REFERENCES artists(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS artist_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL UNIQUE REFERENCES artists(id) ON DELETE CASCADE,
  legal_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  bank_account_number TEXT DEFAULT '',
  bank_account_holder TEXT DEFAULT '',
  tax_id TEXT DEFAULT '',
  notification_email INTEGER NOT NULL DEFAULT 1,
  notification_payout INTEGER NOT NULL DEFAULT 1,
  notification_statement INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  upc TEXT NOT NULL UNIQUE,
  release_type TEXT NOT NULL DEFAULT 'Single' CHECK (release_type IN ('Single', 'EP', 'Album')),
  release_date TEXT NOT NULL,
  primary_artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE RESTRICT,
  cover_color TEXT DEFAULT '#65D64A',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  release_id INTEGER NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  isrc TEXT NOT NULL UNIQUE,
  primary_artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE RESTRICT,
  collaborating_artists TEXT DEFAULT '',
  duration_seconds INTEGER DEFAULT 180,
  genre TEXT DEFAULT 'Electronic / Indie',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS artist_agreements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist_percentage REAL NOT NULL CHECK (artist_percentage >= 0 AND artist_percentage <= 100),
  label_percentage REAL NOT NULL CHECK (label_percentage >= 0 AND label_percentage <= 100),
  effective_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'terminated')),
  notes TEXT DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS royalty_splits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('artist', 'release', 'track')),
  artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  release_id INTEGER REFERENCES releases(id) ON DELETE CASCADE,
  track_id INTEGER REFERENCES tracks(id) ON DELETE CASCADE,
  artist_percentage REAL NOT NULL CHECK (artist_percentage >= 0 AND artist_percentage <= 100),
  label_percentage REAL NOT NULL CHECK (label_percentage >= 0 AND label_percentage <= 100),
  effective_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  agreement_id INTEGER REFERENCES artist_agreements(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS distributors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  default_currency TEXT NOT NULL DEFAULT 'IDR',
  column_mapping_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL,
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  reporting_period TEXT NOT NULL,
  source_currency TEXT NOT NULL DEFAULT 'IDR',
  exchange_rate REAL NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('Uploaded', 'Processing', 'Needs Review', 'Ready to Import', 'Imported', 'Failed')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  valid_rows INTEGER NOT NULL DEFAULT 0,
  error_rows INTEGER NOT NULL DEFAULT 0,
  duplicate_rows INTEGER NOT NULL DEFAULT 0,
  total_idr REAL NOT NULL DEFAULT 0,
  uploaded_by INTEGER REFERENCES users(id),
  imported_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  raw_data_json TEXT NOT NULL,
  reporting_period TEXT DEFAULT '',
  platform TEXT DEFAULT '',
  artist_name TEXT DEFAULT '',
  track_title TEXT DEFAULT '',
  isrc TEXT DEFAULT '',
  streams INTEGER DEFAULT 0,
  gross_royalty REAL DEFAULT 0,
  net_royalty REAL DEFAULT 0,
  currency TEXT DEFAULT 'IDR',
  territory TEXT DEFAULT '',
  matched_artist_id INTEGER REFERENCES artists(id),
  matched_track_id INTEGER REFERENCES tracks(id),
  matched_release_id INTEGER REFERENCES releases(id),
  validation_status TEXT NOT NULL CHECK (validation_status IN ('valid', 'error', 'duplicate')),
  validation_errors_json TEXT NOT NULL DEFAULT '[]',
  row_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS royalty_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES import_batches(id),
  import_row_id INTEGER REFERENCES import_rows(id),
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  track_id INTEGER NOT NULL REFERENCES tracks(id),
  release_id INTEGER NOT NULL REFERENCES releases(id),
  platform TEXT NOT NULL,
  territory TEXT NOT NULL DEFAULT 'ID',
  reporting_period TEXT NOT NULL,
  transaction_date TEXT NOT NULL,
  streams INTEGER NOT NULL DEFAULT 0,
  original_currency TEXT NOT NULL DEFAULT 'IDR',
  original_gross REAL NOT NULL DEFAULT 0,
  original_net REAL NOT NULL DEFAULT 0,
  exchange_rate REAL NOT NULL DEFAULT 1,
  conversion_date TEXT NOT NULL,
  converted_idr_gross REAL NOT NULL DEFAULT 0,
  converted_idr_net REAL NOT NULL DEFAULT 0,
  row_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS royalty_allocations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES royalty_transactions(id),
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  track_id INTEGER NOT NULL REFERENCES tracks(id),
  release_id INTEGER NOT NULL REFERENCES releases(id),
  split_id INTEGER REFERENCES royalty_splits(id),
  split_scope TEXT NOT NULL CHECK (split_scope IN ('track', 'release', 'artist')),
  artist_percentage REAL NOT NULL,
  label_percentage REAL NOT NULL,
  artist_earnings_idr REAL NOT NULL,
  label_earnings_idr REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS royalty_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  track_id INTEGER REFERENCES tracks(id),
  reporting_period TEXT NOT NULL,
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('credit', 'debit', 'reversal')),
  reference_transaction_id INTEGER REFERENCES royalty_transactions(id),
  amount_idr REAL NOT NULL,
  artist_earnings_idr REAL NOT NULL,
  label_earnings_idr REAL NOT NULL,
  reason TEXT NOT NULL,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  amount_idr REAL NOT NULL CHECK (amount_idr > 0),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Cancelled')),
  payment_method TEXT NOT NULL,
  payment_reference TEXT DEFAULT '',
  payment_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  updated_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payout_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payout_id INTEGER NOT NULL REFERENCES payouts(id) ON DELETE CASCADE,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  event_type TEXT NOT NULL,
  previous_status TEXT DEFAULT '',
  new_status TEXT NOT NULL,
  amount_idr REAL NOT NULL,
  payment_reference TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  actor_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL DEFAULT 'system',
  user_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT DEFAULT '127.0.0.1',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rt_period ON royalty_transactions(reporting_period);
CREATE INDEX IF NOT EXISTS idx_rt_artist ON royalty_transactions(artist_id);
CREATE INDEX IF NOT EXISTS idx_rt_track ON royalty_transactions(track_id);
CREATE INDEX IF NOT EXISTS idx_rt_platform ON royalty_transactions(platform);
CREATE INDEX IF NOT EXISTS idx_ra_artist ON royalty_allocations(artist_id);
CREATE INDEX IF NOT EXISTS idx_payouts_artist ON payouts(artist_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
`;

export const PG_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS artists (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  stage_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  bio TEXT DEFAULT '',
  country TEXT DEFAULT 'Indonesia',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'artist')),
  artist_id INTEGER REFERENCES artists(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS artist_profiles (
  id SERIAL PRIMARY KEY,
  artist_id INTEGER NOT NULL UNIQUE REFERENCES artists(id) ON DELETE CASCADE,
  legal_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  bank_account_number TEXT DEFAULT '',
  bank_account_holder TEXT DEFAULT '',
  tax_id TEXT DEFAULT '',
  notification_email INTEGER NOT NULL DEFAULT 1,
  notification_payout INTEGER NOT NULL DEFAULT 1,
  notification_statement INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS releases (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  upc TEXT NOT NULL UNIQUE,
  release_type TEXT NOT NULL DEFAULT 'Single' CHECK (release_type IN ('Single', 'EP', 'Album')),
  release_date TEXT NOT NULL,
  primary_artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE RESTRICT,
  cover_color TEXT DEFAULT '#187A32',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracks (
  id SERIAL PRIMARY KEY,
  release_id INTEGER NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  isrc TEXT NOT NULL UNIQUE,
  primary_artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE RESTRICT,
  collaborating_artists TEXT DEFAULT '',
  duration_seconds INTEGER DEFAULT 180,
  genre TEXT DEFAULT 'Electronic / Indie',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS artist_agreements (
  id SERIAL PRIMARY KEY,
  artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist_percentage DOUBLE PRECISION NOT NULL CHECK (artist_percentage >= 0 AND artist_percentage <= 100),
  label_percentage DOUBLE PRECISION NOT NULL CHECK (label_percentage >= 0 AND label_percentage <= 100),
  effective_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'terminated')),
  notes TEXT DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS royalty_splits (
  id SERIAL PRIMARY KEY,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('artist', 'release', 'track')),
  artist_id INTEGER NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  release_id INTEGER REFERENCES releases(id) ON DELETE CASCADE,
  track_id INTEGER REFERENCES tracks(id) ON DELETE CASCADE,
  artist_percentage DOUBLE PRECISION NOT NULL CHECK (artist_percentage >= 0 AND artist_percentage <= 100),
  label_percentage DOUBLE PRECISION NOT NULL CHECK (label_percentage >= 0 AND label_percentage <= 100),
  effective_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  agreement_id INTEGER REFERENCES artist_agreements(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS distributors (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  default_currency TEXT NOT NULL DEFAULT 'IDR',
  column_mapping_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS import_batches (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  distributor_id INTEGER NOT NULL REFERENCES distributors(id),
  reporting_period TEXT NOT NULL,
  source_currency TEXT NOT NULL DEFAULT 'IDR',
  exchange_rate DOUBLE PRECISION NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('Uploaded', 'Processing', 'Needs Review', 'Ready to Import', 'Imported', 'Failed')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  valid_rows INTEGER NOT NULL DEFAULT 0,
  error_rows INTEGER NOT NULL DEFAULT 0,
  duplicate_rows INTEGER NOT NULL DEFAULT 0,
  total_idr DOUBLE PRECISION NOT NULL DEFAULT 0,
  uploaded_by INTEGER REFERENCES users(id),
  imported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS import_rows (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  raw_data_json TEXT NOT NULL,
  reporting_period TEXT DEFAULT '',
  platform TEXT DEFAULT '',
  artist_name TEXT DEFAULT '',
  track_title TEXT DEFAULT '',
  isrc TEXT DEFAULT '',
  streams BIGINT DEFAULT 0,
  gross_royalty DOUBLE PRECISION DEFAULT 0,
  net_royalty DOUBLE PRECISION DEFAULT 0,
  currency TEXT DEFAULT 'IDR',
  territory TEXT DEFAULT '',
  matched_artist_id INTEGER REFERENCES artists(id),
  matched_track_id INTEGER REFERENCES tracks(id),
  matched_release_id INTEGER REFERENCES releases(id),
  validation_status TEXT NOT NULL CHECK (validation_status IN ('valid', 'error', 'duplicate')),
  validation_errors_json TEXT NOT NULL DEFAULT '[]',
  row_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS royalty_transactions (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER NOT NULL REFERENCES import_batches(id),
  import_row_id INTEGER REFERENCES import_rows(id),
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  track_id INTEGER NOT NULL REFERENCES tracks(id),
  release_id INTEGER NOT NULL REFERENCES releases(id),
  platform TEXT NOT NULL,
  territory TEXT NOT NULL DEFAULT 'ID',
  reporting_period TEXT NOT NULL,
  transaction_date TEXT NOT NULL,
  streams BIGINT NOT NULL DEFAULT 0,
  original_currency TEXT NOT NULL DEFAULT 'IDR',
  original_gross DOUBLE PRECISION NOT NULL DEFAULT 0,
  original_net DOUBLE PRECISION NOT NULL DEFAULT 0,
  exchange_rate DOUBLE PRECISION NOT NULL DEFAULT 1,
  conversion_date TEXT NOT NULL,
  converted_idr_gross DOUBLE PRECISION NOT NULL DEFAULT 0,
  converted_idr_net DOUBLE PRECISION NOT NULL DEFAULT 0,
  row_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS royalty_allocations (
  id SERIAL PRIMARY KEY,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES royalty_transactions(id),
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  track_id INTEGER NOT NULL REFERENCES tracks(id),
  release_id INTEGER NOT NULL REFERENCES releases(id),
  split_id INTEGER REFERENCES royalty_splits(id),
  split_scope TEXT NOT NULL CHECK (split_scope IN ('track', 'release', 'artist')),
  artist_percentage DOUBLE PRECISION NOT NULL,
  label_percentage DOUBLE PRECISION NOT NULL,
  artist_earnings_idr DOUBLE PRECISION NOT NULL,
  label_earnings_idr DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS royalty_adjustments (
  id SERIAL PRIMARY KEY,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  track_id INTEGER REFERENCES tracks(id),
  reporting_period TEXT NOT NULL,
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('credit', 'debit', 'reversal')),
  reference_transaction_id INTEGER REFERENCES royalty_transactions(id),
  amount_idr DOUBLE PRECISION NOT NULL,
  artist_earnings_idr DOUBLE PRECISION NOT NULL,
  label_earnings_idr DOUBLE PRECISION NOT NULL,
  reason TEXT NOT NULL,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payouts (
  id SERIAL PRIMARY KEY,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  amount_idr DOUBLE PRECISION NOT NULL CHECK (amount_idr > 0),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Cancelled')),
  payment_method TEXT NOT NULL,
  payment_reference TEXT DEFAULT '',
  payment_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  updated_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payout_transactions (
  id SERIAL PRIMARY KEY,
  payout_id INTEGER NOT NULL REFERENCES payouts(id) ON DELETE CASCADE,
  artist_id INTEGER NOT NULL REFERENCES artists(id),
  event_type TEXT NOT NULL,
  previous_status TEXT DEFAULT '',
  new_status TEXT NOT NULL,
  amount_idr DOUBLE PRECISION NOT NULL,
  payment_reference TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  actor_id INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_email TEXT NOT NULL DEFAULT 'system',
  user_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT DEFAULT '127.0.0.1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by INTEGER REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rt_period ON royalty_transactions(reporting_period);
CREATE INDEX IF NOT EXISTS idx_rt_artist ON royalty_transactions(artist_id);
CREATE INDEX IF NOT EXISTS idx_rt_track ON royalty_transactions(track_id);
CREATE INDEX IF NOT EXISTS idx_rt_platform ON royalty_transactions(platform);
CREATE INDEX IF NOT EXISTS idx_ra_artist ON royalty_allocations(artist_id);
CREATE INDEX IF NOT EXISTS idx_payouts_artist ON payouts(artist_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
`;
