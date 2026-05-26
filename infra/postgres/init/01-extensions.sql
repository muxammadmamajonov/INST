-- Runs once on first init of the local Docker Postgres volume.
-- Supabase already ships these; safe to skip there.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
