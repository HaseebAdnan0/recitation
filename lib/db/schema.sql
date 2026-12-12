-- ─────────────────────────────────────────────────────────────────────────
-- Community backend schema (MySQL / Hostinger).
--
-- Holds accounts, magic-link tokens, sessions, published recitations, and
-- upvotes. Audio bytes live in Cloudflare R2; only the object key + public URL
-- are stored here. Apply with `npm run db:migrate` (uses .env.local).
--
-- All statements are idempotent (CREATE TABLE IF NOT EXISTS).
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email        VARCHAR(255)    NOT NULL,
  display_name VARCHAR(80)     NULL,
  role         ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Passwordless sign-in tokens. The raw token travels only in the email link;
-- we store its sha256 so a DB leak can't be replayed.
CREATE TABLE IF NOT EXISTS auth_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email       VARCHAR(255)    NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  expires_at  DATETIME        NOT NULL,
  consumed_at DATETIME        NULL DEFAULT NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_auth_token_hash (token_hash),
  KEY idx_auth_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Server-side sessions. id = sha256(cookie secret); the secret lives only in
-- the user's httpOnly cookie.
CREATE TABLE IF NOT EXISTS sessions (
  id         CHAR(64)        NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  expires_at DATETIME        NOT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sessions_user (user_id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A published recitation. user_id is always recorded (admin can see the owner);
-- is_anonymous controls whether the public API exposes the uploader's name.
CREATE TABLE IF NOT EXISTS recitations (
  id           CHAR(36)        NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  is_anonymous TINYINT(1)      NOT NULL DEFAULT 0,
  title        VARCHAR(160)    NOT NULL,
  surah_number SMALLINT UNSIGNED NOT NULL,
  ayah_start   SMALLINT UNSIGNED NOT NULL,
  ayah_end     SMALLINT UNSIGNED NOT NULL,
  reciter_name VARCHAR(120)    NULL,
  audio_key    VARCHAR(255)    NOT NULL,
  audio_url    VARCHAR(500)    NOT NULL,
  mime         VARCHAR(60)     NULL,
  duration_ms  INT UNSIGNED    NULL,
  timings_json JSON            NOT NULL,
  upvote_count INT UNSIGNED    NOT NULL DEFAULT 0,
  status       ENUM('public','removed') NOT NULL DEFAULT 'public',
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_rec_status_created  (status, created_at),
  KEY idx_rec_status_upvotes  (status, upvote_count),
  KEY idx_rec_reciter         (reciter_name),
  KEY idx_rec_surah           (surah_number),
  KEY idx_rec_user            (user_id),
  CONSTRAINT fk_rec_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One upvote per user per recitation (enforced by the composite primary key).
CREATE TABLE IF NOT EXISTS upvotes (
  user_id       BIGINT UNSIGNED NOT NULL,
  recitation_id CHAR(36)        NOT NULL,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, recitation_id),
  KEY idx_upvote_rec (recitation_id),
  CONSTRAINT fk_upvote_user FOREIGN KEY (user_id)       REFERENCES users(id)       ON DELETE CASCADE,
  CONSTRAINT fk_upvote_rec  FOREIGN KEY (recitation_id) REFERENCES recitations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- User reports for moderation (Phase 6).
CREATE TABLE IF NOT EXISTS reports (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  recitation_id    CHAR(36)        NOT NULL,
  reporter_user_id BIGINT UNSIGNED NULL,
  reason           VARCHAR(80)     NOT NULL,
  details          VARCHAR(500)    NULL,
  created_at       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at      DATETIME        NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_report_rec (recitation_id),
  CONSTRAINT fk_report_rec FOREIGN KEY (recitation_id) REFERENCES recitations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cached ayah timings for Haramain Taraweeh recordings streamed from archive.org.
-- No audio bytes are ever stored here; only the computed verse timing metadata.
CREATE TABLE IF NOT EXISTS archive_timings (
  mosque       ENUM('makkah','madinah') NOT NULL,
  hijri_year   SMALLINT UNSIGNED        NOT NULL,
  surah_number SMALLINT UNSIGNED        NOT NULL,
  item_id      VARCHAR(120)             NOT NULL,
  timings_json JSON                     NOT NULL,
  updated_at   TIMESTAMP                NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (mosque, hijri_year, surah_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One like per user per library recording. The recordings themselves are static
-- files, so the id has no table to reference. The app also creates this table.
CREATE TABLE IF NOT EXISTS recording_likes (
  recording_id VARCHAR(255)    CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (recording_id, user_id),
  KEY idx_recording_like_user (user_id),
  CONSTRAINT fk_recording_like_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A saved Studio project. Audio the user uploaded stays in their browser; only
-- the edit itself is stored. The app also creates this table.
CREATE TABLE IF NOT EXISTS studio_projects (
  id         CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  title      VARCHAR(160)    NOT NULL,
  data_json  MEDIUMTEXT      NOT NULL,
  updated_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_project_user (user_id, updated_at),
  CONSTRAINT fk_project_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seconds of audio each user has had transcribed in a month (UTC, "2026-12").
-- The app also creates this table.
CREATE TABLE IF NOT EXISTS ai_usage (
  user_id BIGINT UNSIGNED NOT NULL,
  month   CHAR(7)         CHARACTER SET ascii NOT NULL,
  seconds INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, month),
  CONSTRAINT fk_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A paid plan, bought through Paddle or given by an admin. The app also creates
-- this table.
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                BIGINT UNSIGNED NOT NULL,
  plan                   ENUM('pro','team') NOT NULL,
  source                 ENUM('paddle','grant') NOT NULL,
  active                 TINYINT(1)      NOT NULL DEFAULT 1,
  ends_at                DATETIME        NULL DEFAULT NULL,
  paddle_customer_id     VARCHAR(64)     NULL,
  paddle_subscription_id VARCHAR(64)     NULL,
  paddle_occurred_at     DATETIME(6)     NULL,
  updated_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, source),
  UNIQUE KEY uq_subscription_paddle (paddle_subscription_id),
  CONSTRAINT fk_subscription_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The logo and end screen text an account starts new projects with. The logo is
-- a small image inside the JSON. The app also creates this table.
CREATE TABLE IF NOT EXISTS brand_kits (
  user_id    BIGINT UNSIGNED NOT NULL,
  data_json  MEDIUMTEXT      NOT NULL,
  updated_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_brand_kit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
