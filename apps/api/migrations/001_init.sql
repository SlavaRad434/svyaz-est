-- Миграция 1: базовые таблицы (users, sessions, observations, moderation_actions).
-- Соответствует ER-модели (docs/architecture.md §4, ADR-005: координат нет, только cell_id).

CREATE TABLE IF NOT EXISTS users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_provider TEXT NOT NULL,
  provider_subject  TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (identity_provider, provider_subject)
);

CREATE TABLE IF NOT EXISTS observations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id          UUID NOT NULL UNIQUE,
  author_id           UUID REFERENCES users (id),
  cell_id             TEXT NOT NULL,
  grid_version        TEXT NOT NULL,
  kind                TEXT NOT NULL CHECK (kind IN ('measurement', 'failure-event')),
  occurred_at         TIMESTAMPTZ NOT NULL,
  submitted_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden')),
  operator_id         TEXT,
  network_type        TEXT NOT NULL,
  transport           TEXT NOT NULL,
  vpn                 TEXT NOT NULL,
  environment         TEXT NOT NULL,
  -- детали замера (kind = measurement):
  download_mbps       DOUBLE PRECISION,
  upload_mbps         DOUBLE PRECISION,
  rtt_ms              DOUBLE PRECISION,
  source              TEXT,
  input_method        TEXT,
  method_version      TEXT,
  metadata_provenance JSONB,
  test_session_id     UUID,
  -- детали события ошибки (kind = failure-event):
  stage               TEXT,
  error_code          TEXT,
  failure_metadata    JSONB
);

CREATE INDEX IF NOT EXISTS idx_observations_cell ON observations (cell_id);
CREATE INDEX IF NOT EXISTS idx_observations_status ON observations (status);

-- Квитанции приёма: идемпотентность повторов (US-12) — по одной на наблюдение.
CREATE TABLE IF NOT EXISTS receipts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  observation_id UUID NOT NULL UNIQUE REFERENCES observations (id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type    TEXT NOT NULL,
  target_id      TEXT NOT NULL,
  observation_id UUID REFERENCES observations (id),
  moderator_id   UUID REFERENCES users (id),
  action         TEXT NOT NULL CHECK (action IN ('hide', 'restore', 'delete')),
  reason         TEXT NOT NULL,
  purge_after    TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_moderation_target ON moderation_actions (target_type, target_id);
