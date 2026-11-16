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

UPDATE users
SET role = 'admin'
WHERE
    id = 1;

ALTER TABLE users
ADD COLUMN IF NOT EXISTS preferences JSONB not NULL DEFAULT '{}';

ALTER TABLE themes
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_themes_user_actice_unique ON themes (user_id)
where
    is_active = TRUE;

DROP TABLE uploads;

DROP TABLE chat_session;

-- // 主题配置表
CREATE TABLE IF NOT EXISTS themes (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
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
CREATE INDEX IF NOT EXISTS idx_themes_user_id ON themes (user_id);

CREATE TABLE IF NOT EXISTS uploads (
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

CREATE TABLE IF NOT EXISTS daily_tasks (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    task_date DATE NOT NULL,
    difficulty VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    completed_status VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- 同一用户下任务日期不允许重复
    CONSTRAINT daily_tasks_difficulty_check CHECK (difficulty IN ('pain', 'normal', 'hard')),
    CONSTRAINT daily_tasks_completed_status_check CHECK (
        completed_status IN ('completed', 'processing', 'uncompleted')
    )
);

-- 最常用查询：按"用户 + 日期"取当天任务列表，建联合索引
CREATE INDEX IF NOT EXISTS idx_daily_tasks_user_date ON daily_tasks (user_id, task_date);

-- 定时任务会按"task_date < 今天 AND status = processing"扫表，单独建索引加速批量更新
CREATE INDEX IF NOT EXISTS idx_daily_tasks_overdue ON daily_tasks (task_date)
WHERE
    completed_status = 'processing';

ALTER TABLE daily_tasks
ALTER COLUMN completed_status
SET DEFAULT 'processing';

-- 聊天会话表：只存"会话元数据"（归属、标题、时间）
CREATE TABLE IF NOT EXISTS chat_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL DEFAULT '新对话',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 会话列表永远按 user_id 过滤 + 最近发言倒序，建联合索引
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_updated ON chat_sessions (user_id, updated_at DESC);

-- 逻辑删除标记，全项目统一语义：FALSE=正常（默认），TRUE=已删除
ALTER TABLE chat_sessions
ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

-- 列表查询固定带 is_deleted = FALSE，部分索引只覆盖活跃会话，体积更小
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_active ON chat_sessions (user_id, updated_at DESC)
WHERE
    is_deleted = FALSE;


CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES chat_sessions (id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chat_messages_role_check CHECK (role IN ('user', 'ai'))
);

-- 按会话拉历史：session_id 等值过滤 + created_at 排序
CREATE INDEX IF NOT EXISTS idx_chat_messages_session
    ON chat_messages(session_id, created_at);


CREATE TABLE IF NOT EXISTS echoes(
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    source varchar(50) NOT NULL,
    remark TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 列表固定按 user_id 过滤 + 创建时间倒序，建联合索引避免全表扫描
CREATE INDEX IF NOT EXISTS idx_echoes_user_created ON echoes (user_id, created_at DESC);