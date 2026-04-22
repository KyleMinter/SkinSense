-- ─────────────────────────────────────────────────────────────────────────
--  V1__initial_schema.sql
--
--  Flyway runs this exactly once, then records it in flyway_schema_history.
--  Every subsequent environment (local, CI, production) gets this schema
--  automatically on first startup — no manual steps required.
--
--  To make a schema change:
--    1. Create V2__describe_your_change.sql alongside this file.
--    2. Flyway runs it on the next startup in every environment.
--    3. Never edit a migration that has already been applied.
-- ─────────────────────────────────────────────────────────────────────────

-- Tracks each run of the GLOBOCAN ingestion pipeline.
-- Written by the ingestion service (Python); read by the Spring Boot API.
CREATE TABLE IF NOT EXISTS ingestion_jobs (
    id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    status        VARCHAR(20)  NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending','running','completed','failed')),
    triggered_by  VARCHAR(50)  NOT NULL DEFAULT 'unknown',
    started_at    TIMESTAMPTZ,
    finished_at   TIMESTAMPTZ,
    rows_upserted INTEGER,
    error_message TEXT,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- TODO: add your application tables here as V2, V3, etc.
