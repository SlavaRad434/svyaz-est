-- Миграция 3: провайдер по ASN (определяется сервером по IP, сам IP не хранится — ADR-005).
ALTER TABLE observations ADD COLUMN IF NOT EXISTS isp_name TEXT;
