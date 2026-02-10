
-- สร้าง enum ประเภทช่วงเวลา
DO $$ BEGIN
  CREATE TYPE period AS ENUM ('PAST','PRESENT','FUTURE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ตารางผู้ใช้
CREATE TABLE IF NOT EXISTS users (
  id              BIGSERIAL PRIMARY KEY,
  email           VARCHAR(255) NOT NULL UNIQUE,
  username        VARCHAR(50)  NOT NULL UNIQUE,
  password_hash   TEXT         NOT NULL,
  display_name    VARCHAR(100),
  avatar_url      TEXT,
  bio             TEXT,
  role            VARCHAR(10)  NOT NULL DEFAULT 'USER', -- USER/ADMIN
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_login_at   TIMESTAMPTZ
);

-- ตารางโพสต์
CREATE TABLE IF NOT EXISTS posts (
  id              BIGSERIAL PRIMARY KEY,
  author_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           VARCHAR(200) NOT NULL,
  content         TEXT         NOT NULL,
  period          period       NOT NULL,
  cover_image_url TEXT,
  slug            VARCHAR(220) UNIQUE,
  is_public       BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_posts_created_period ON posts (created_at DESC, period);

-- ตารางภาพประกอบของโพสต์
CREATE TABLE IF NOT EXISTS post_images (
  id              BIGSERIAL PRIMARY KEY,
  post_id         BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  image_url       TEXT   NOT NULL,
  alt_text        VARCHAR(200),
  sort_order      INT    NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_post_images_post ON post_images (post_id, sort_order);

-- ตารางคอมเมนต์
CREATE TABLE IF NOT EXISTS comments (
  id              BIGSERIAL PRIMARY KEY,
  post_id         BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id       BIGINT REFERENCES users(id) ON DELETE SET NULL,
  content         TEXT   NOT NULL,
  is_flagged      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments (post_id, created_at DESC);

-- ตารางแท็ก
CREATE TABLE IF NOT EXISTS tags (
  id              BIGSERIAL PRIMARY KEY,
  slug            VARCHAR(50) NOT NULL UNIQUE,
  display_name    VARCHAR(100) NOT NULL
);

-- ความสัมพันธ์โพสต์↔แท็ก (many-to-many)
CREATE TABLE IF NOT EXISTS post_tags (
  post_id         BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id          BIGINT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

-- Refresh tokens สำหรับ JWT แบบปลอดภัย (เก็บ hash)
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT   NOT NULL,
  issued_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ NOT NULL,
  revoked_at      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens (user_id, expires_at);
