-- ============================================================
-- MUSE Migration 001 — Add active_museum_id to chat_sessions
-- Run this in Supabase SQL Editor (safe to run multiple times)
-- ============================================================

-- Add active_museum_id to preserve museum context across chat sessions.
-- Stores the OSM/Overpass museum ID (e.g. "osm:way:12345") as a plain TEXT
-- reference — not the full museum object — so it always stays current.
ALTER TABLE chat_sessions
    ADD COLUMN IF NOT EXISTS active_museum_id TEXT;

-- The existing RLS policies on chat_sessions already cover this column
-- (policies are row-level, not column-level).
-- No new policy required.
