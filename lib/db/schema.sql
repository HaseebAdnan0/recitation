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

-- Ayah and word times found in a library recording, so it is only transcribed
-- once. `result` is gzipped JSON, or null when no ayahs were heard. The app also creates this table.
CREATE TABLE IF NOT EXISTS recording_timings (
  recording_id VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  duration_ms  INT UNSIGNED NOT NULL,
  result       MEDIUMBLOB   NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (recording_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Videos made on plans that limit them (month is UTC, "2026-12"). The app also
-- creates this table.
CREATE TABLE IF NOT EXISTS video_exports (
  id      CHAR(36) CHARACTER SET ascii NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  month   CHAR(7)  CHARACTER SET ascii NOT NULL,
  seconds INT UNSIGNED    NOT NULL,
  PRIMARY KEY (id),
  KEY idx_exports_user_month (user_id, month),
  CONSTRAINT fk_exports_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A paid plan, bought through Paddle or given by an admin. The app also creates
-- this table.
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                BIGINT UNSIGNED NOT NULL,
  plan                   ENUM('pro','team','agency') NOT NULL,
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

-- A seat on someone's Team plan. member_id stays null until the person accepts
-- the invitation. The app also creates this table, and each one below.
CREATE TABLE IF NOT EXISTS team_members (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id   BIGINT UNSIGNED NOT NULL,
  email      VARCHAR(255)    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id  BIGINT UNSIGNED NULL DEFAULT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_team_email (owner_id, email),
  UNIQUE KEY uq_team_member (member_id),
  KEY idx_team_invited (email),
  CONSTRAINT fk_team_owner  FOREIGN KEY (owner_id)  REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_team_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Invitation emails of the last day, to limit how many go out.
CREATE TABLE IF NOT EXISTS team_invite_emails (
  id       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id BIGINT UNSIGNED NOT NULL,
  email    VARCHAR(255)    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sent_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_invite_owner (owner_id, sent_at),
  KEY idx_invite_email (email, sent_at),
  CONSTRAINT fk_invite_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A project its owner lets their team open and edit.
CREATE TABLE IF NOT EXISTS project_shares (
  project_id    CHAR(36)        CHARACTER SET ascii NOT NULL,
  team_owner_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (project_id),
  KEY idx_share_team (team_owner_id),
  CONSTRAINT fk_share_project FOREIGN KEY (project_id)    REFERENCES studio_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_share_team    FOREIGN KEY (team_owner_id) REFERENCES users(id)           ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A video anyone with the link can watch and comment on. Only the sha256 of the
-- link's secret is stored, and it is null until the upload is confirmed.
CREATE TABLE IF NOT EXISTS review_links (
  id          CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        CHARACTER SET ascii NULL DEFAULT NULL,
  title       VARCHAR(160)    NOT NULL,
  video_key   VARCHAR(255)    NOT NULL,
  approved_by VARCHAR(80)     NULL DEFAULT NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at  DATETIME        NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_review_token (token_hash),
  KEY idx_review_user (user_id, created_at),
  KEY idx_review_expiry (expires_at),
  CONSTRAINT fk_review_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What viewers said about a moment of the video.
CREATE TABLE IF NOT EXISTS review_comments (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  link_id    CHAR(36)        CHARACTER SET ascii NOT NULL,
  author     VARCHAR(80)     NOT NULL,
  body       VARCHAR(1000)   NOT NULL,
  at_ms      INT UNSIGNED    NOT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_review_comment (link_id, at_ms),
  CONSTRAINT fk_review_comment FOREIGN KEY (link_id) REFERENCES review_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A video someone plans to post. The app also creates this table.
CREATE TABLE IF NOT EXISTS plan_items (
  id           CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(160)    NOT NULL,
  surah        SMALLINT UNSIGNED NULL,
  from_ayah    SMALLINT UNSIGNED NULL,
  to_ayah      SMALLINT UNSIGNED NULL,
  reciter      VARCHAR(120)    NULL,
  platforms    VARCHAR(80)     CHARACTER SET ascii NOT NULL,
  post_at      DATETIME        NOT NULL,
  status       ENUM('planned','made','posted') NOT NULL DEFAULT 'planned',
  project_id   CHAR(36)        CHARACTER SET ascii NULL,
  autopilot_id CHAR(36)        CHARACTER SET ascii NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_plan_item_user (user_id, post_at),
  KEY idx_plan_item_autopilot (autopilot_id),
  CONSTRAINT fk_plan_item_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A video that went out, with the numbers Instagram gave for it. The app also
-- creates this table.
CREATE TABLE IF NOT EXISTS posted_videos (
  id             CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id        BIGINT UNSIGNED NOT NULL,
  platform       ENUM('youtube','instagram','tiktok','facebook') NOT NULL,
  url            VARCHAR(500)    NOT NULL,
  external_id    VARCHAR(100)    CHARACTER SET ascii NULL,
  title          VARCHAR(160)    NOT NULL,
  surah          SMALLINT UNSIGNED NULL,
  from_ayah      SMALLINT UNSIGNED NULL,
  to_ayah        SMALLINT UNSIGNED NULL,
  reciter        VARCHAR(120)    NULL,
  duration_ms    INT UNSIGNED    NULL,
  plan_item_id   CHAR(36)        CHARACTER SET ascii NULL,
  posted_at      DATETIME        NOT NULL,
  views          BIGINT UNSIGNED NULL,
  likes          BIGINT UNSIGNED NULL,
  stats_at       DATETIME        NULL,
  stats_tried_at DATETIME        NULL,
  created_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_posted_user (user_id, posted_at),
  KEY idx_posted_plan_item (plan_item_id),
  CONSTRAINT fk_posted_user      FOREIGN KEY (user_id)      REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_posted_plan_item FOREIGN KEY (plan_item_id) REFERENCES plan_items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A series of videos planned a month at a time, with its posting times kept in
-- the zone they were chosen in. The app also creates this table.
CREATE TABLE IF NOT EXISTS autopilots (
  id            CHAR(36)          CHARACTER SET ascii NOT NULL,
  user_id       BIGINT UNSIGNED   NOT NULL,
  reciter_id    SMALLINT UNSIGNED NOT NULL,
  project_id    CHAR(36)          CHARACTER SET ascii NULL,
  passage_set   VARCHAR(20)       CHARACTER SET ascii NOT NULL,
  surah         SMALLINT UNSIGNED NULL,
  max_ayahs     SMALLINT UNSIGNED NOT NULL,
  weekdays      VARCHAR(20)       CHARACTER SET ascii NOT NULL,
  post_time     CHAR(5)           CHARACTER SET ascii NOT NULL,
  time_zone     VARCHAR(64)       CHARACTER SET ascii NOT NULL,
  platforms     VARCHAR(80)       CHARACTER SET ascii NOT NULL,
  paused        TINYINT(1)        NOT NULL DEFAULT 0,
  planned_until DATETIME          NOT NULL,
  created_at    TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_autopilot_user (user_id, created_at),
  CONSTRAINT fk_autopilot_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Each account's masjid: its name, logo and imam, put on clips made in Masjid mode.
CREATE TABLE IF NOT EXISTS masjids (
  user_id    BIGINT UNSIGNED NOT NULL,
  data_json  MEDIUMTEXT      NOT NULL,
  updated_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_masjid_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A channel's public page at /c/handle, hidden until published. The app also creates this table.
CREATE TABLE IF NOT EXISTS channels (
  user_id      BIGINT UNSIGNED NOT NULL,
  handle       VARCHAR(30)     CHARACTER SET ascii NOT NULL,
  name         VARCHAR(60)     NOT NULL,
  bio          VARCHAR(300)    NOT NULL,
  links_json   TEXT            NOT NULL,
  videos_json  TEXT            NOT NULL,
  logo         MEDIUMTEXT      NULL,
  logo_version CHAR(36)        CHARACTER SET ascii NOT NULL,
  is_published TINYINT(1)      NOT NULL DEFAULT 0,
  updated_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_channel_handle (handle),
  CONSTRAINT fk_channel_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A link for a client to approve a month of planned videos. Only the sha256 of its
-- secret is stored. The app also creates this table and the two after it.
CREATE TABLE IF NOT EXISTS approval_links (
  id         CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64)        CHARACTER SET ascii NOT NULL,
  title      VARCHAR(80)     NOT NULL,
  starts_at  DATETIME        NOT NULL,
  ends_at    DATETIME        NOT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME        NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_approval_token (token_hash),
  KEY idx_approval_user (user_id, created_at),
  KEY idx_approval_expiry (expires_at),
  CONSTRAINT fk_approval_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- What clients decided about a planned video. The last one on a link stands.
CREATE TABLE IF NOT EXISTS approval_decisions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  link_id      CHAR(36)        CHARACTER SET ascii NOT NULL,
  plan_item_id CHAR(36)        CHARACTER SET ascii NOT NULL,
  author       VARCHAR(80)     NOT NULL,
  decision     ENUM('approved','changes') NOT NULL,
  comment      VARCHAR(1000)   NOT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_decision_link (link_id, id),
  KEY idx_decision_item (plan_item_id),
  CONSTRAINT fk_decision_link FOREIGN KEY (link_id)      REFERENCES approval_links(id) ON DELETE CASCADE,
  CONSTRAINT fk_decision_item FOREIGN KEY (plan_item_id) REFERENCES plan_items(id)     ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The review video that shows with a planned video.
CREATE TABLE IF NOT EXISTS plan_item_reviews (
  plan_item_id CHAR(36) CHARACTER SET ascii NOT NULL,
  review_id    CHAR(36) CHARACTER SET ascii NOT NULL,
  PRIMARY KEY (plan_item_id),
  KEY idx_item_review (review_id),
  CONSTRAINT fk_item_review_item   FOREIGN KEY (plan_item_id) REFERENCES plan_items(id)   ON DELETE CASCADE,
  CONSTRAINT fk_item_review_review FOREIGN KEY (review_id)    REFERENCES review_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A YouTube channel or Instagram account someone connected. tokens is encrypted
-- with the server key numbered key_version. expires_at is when the connection
-- stops working, and null while it has no end. The app also creates this table.
CREATE TABLE IF NOT EXISTS social_accounts (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  platform     ENUM('youtube','instagram') NOT NULL,
  external_id  VARCHAR(64)     CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  display_name VARCHAR(255)    NOT NULL,
  picture_url  VARCHAR(1000)   NULL DEFAULT NULL,
  tokens       TEXT            CHARACTER SET ascii NOT NULL,
  key_version  TINYINT UNSIGNED NOT NULL,
  scopes       VARCHAR(500)    CHARACTER SET ascii NOT NULL,
  expires_at   DATETIME        NULL DEFAULT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_social_account (user_id, platform, external_id),
  CONSTRAINT fk_social_account_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
