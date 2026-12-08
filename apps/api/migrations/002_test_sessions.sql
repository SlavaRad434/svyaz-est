-- Миграция 2: тестовые сессии («билеты» на измерение) и код причины
-- в журнале модерации.

CREATE TABLE IF NOT EXISTS test_sessions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID REFERENCES users (id),
  attempt_id         UUID NOT NULL UNIQUE,
  attempt_token_hash TEXT NOT NULL,
  accept_until       TIMESTAMPTZ NOT NULL,
  method_version     TEXT NOT NULL,
  server_id          TEXT NOT NULL,
  started_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at         TIMESTAMPTZ NOT NULL,
  traffic_limit_bytes BIGINT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'submitted', 'expired'))
);

ALTER TABLE moderation_actions
  ADD COLUMN IF NOT EXISTS reason_code TEXT NOT NULL DEFAULT '';
