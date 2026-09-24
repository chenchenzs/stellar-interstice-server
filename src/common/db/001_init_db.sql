CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(20) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    email VARCHAR(255) UNIQUE,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'))
);

TRUNCATE TABLE users RESTART IDENTITY;

UPDATE users SET role = 'admin' WHERE id = 1;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS preferences JSONB not NULL DEFAULT '{}';

ALTER TABLE themes
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_themes_user_actice_unique ON themes(user_id) where is_active = TRUE;

DROP TABLE uploads;

-- // 主题配置表
CREATE TABLE IF NOT EXISTS themes (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- // 主题名称
    title VARCHAR(100) NOT NULL,
    background_url VARCHAR(500),
    background_color VARCHAR(16),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- 同一用户下主题名不允许重复
    CONSTRAINT themes_user_title_unique UNIQUE (user_id, title)
);

-- 主题列表永远按 user_id 过滤，建索引避免全表扫描
CREATE INDEX IF NOT EXISTS idx_themes_user_id ON themes(user_id);

CREATE TABLE IF NOT EXISTS uploads(
    id BIGSERIAL PRIMARY KEY,
    path VARCHAR(500) NOT NULL UNIQUE,
    origin_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    size BIGINT NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE uploads
    ADD COLUMN IF NOT EXISTS category VARCHAR(50) NOT NULL DEFAULT 'attachments';