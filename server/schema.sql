-- Apply to the game's MySQL-compatible Manus database before enabling sign-in.
CREATE TABLE IF NOT EXISTS sky_pilots (
  id CHAR(36) PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  password_hash VARCHAR(180) NOT NULL,
  unlocked TINYINT NOT NULL DEFAULT 0,
  checkpoint JSON NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_general_ci;

CREATE TABLE IF NOT EXISTS sky_sessions (
  digest CHAR(64) PRIMARY KEY,
  pilot CHAR(36) NOT NULL,
  expires BIGINT NOT NULL,
  INDEX (expires), INDEX (pilot)
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;

CREATE TABLE IF NOT EXISTS sky_orders (
  id CHAR(36) PRIMARY KEY,
  pilot CHAR(36) NOT NULL,
  sku VARCHAR(64) NOT NULL DEFAULT 'skyblazer-full-v1',
  currency CHAR(3) NOT NULL,
  amount INT NOT NULL,
  consent_version VARCHAR(32) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  stripe_session VARCHAR(255) UNIQUE,
  state VARCHAR(16) NOT NULL,
  checkout_url TEXT,
  INDEX (pilot,state)
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;

CREATE TABLE IF NOT EXISTS sky_stripe_events (
  id VARCHAR(255) PRIMARY KEY,
  order_id CHAR(36) NOT NULL,
  event_type VARCHAR(96) NOT NULL,
  received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;

-- A row lock serializes grants, redemptions and score receipts across devices.
CREATE TABLE IF NOT EXISTS sky_careers (
  pilot CHAR(36) PRIMARY KEY,
  callsign VARCHAR(14) UNIQUE,
  progress JSON NOT NULL,
  flight JSON NULL,
  anchor JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_general_ci;

CREATE TABLE IF NOT EXISTS sky_world (
  pilot CHAR(36) NOT NULL,
  period VARCHAR(12) NOT NULL,
  metric VARCHAR(16) NOT NULL,
  points BIGINT UNSIGNED NOT NULL,
  ship VARCHAR(16) NOT NULL,
  wave TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (pilot,period,metric),
  INDEX sky_board (period,metric,points,pilot)
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_general_ci;
