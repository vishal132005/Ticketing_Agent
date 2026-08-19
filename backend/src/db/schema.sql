-- ============================================================
-- MUSE Database Schema — Supabase (PostgreSQL)
-- Run this in Supabase SQL Editor: Dashboard → SQL Editor → New query
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Profiles (extends auth.users) ────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
    id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email       TEXT NOT NULL,
    full_name   TEXT,
    avatar_url  TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr', 'fr')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ
);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO profiles (id, email, full_name)
    VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name')
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ─── Museum Enrichment ────────────────────────────────────
-- Supplements Google Places data with curated ticket prices, descriptions
CREATE TABLE IF NOT EXISTS museum_enrichment (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    google_place_id       TEXT UNIQUE NOT NULL,
    museum_name           TEXT NOT NULL,
    description           TEXT,
    ticket_price_adult    NUMERIC(10,2),
    ticket_price_child    NUMERIC(10,2),
    ticket_price_senior   NUMERIC(10,2),
    currency              TEXT NOT NULL DEFAULT 'INR',
    free_entry            BOOLEAN NOT NULL DEFAULT false,
    booking_url           TEXT,
    accessibility_info    TEXT,
    languages_supported   TEXT[],
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ
);

-- ─── Trips ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trips (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    destination     TEXT NOT NULL,
    destination_lat NUMERIC(10, 7),
    destination_lng NUMERIC(10, 7),
    start_date      DATE,
    end_date        DATE,
    duration_days   INTEGER NOT NULL DEFAULT 2 CHECK (duration_days > 0 AND duration_days <= 30),
    travel_group    TEXT NOT NULL DEFAULT 'solo' CHECK (travel_group IN ('solo','couple','family','friends','group')),
    interests       TEXT[] DEFAULT '{}',
    budget_level    TEXT CHECK (budget_level IN ('budget','moderate','luxury')),
    status          TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning','confirmed','completed','cancelled')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ
);

-- ─── Itineraries ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS itineraries (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trip_id     UUID REFERENCES trips(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    summary     TEXT,
    language    TEXT NOT NULL DEFAULT 'en',
    days_json   JSONB NOT NULL DEFAULT '[]',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Bookings ─────────────────────────────────────────────
CREATE TYPE booking_status AS ENUM (
    'pending_confirmation',
    'pending_payment',
    'confirmed',
    'used',
    'cancelled',
    'refunded'
);

CREATE TABLE IF NOT EXISTS bookings (
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    museum_id         TEXT NOT NULL,               -- Google Place ID
    museum_name       TEXT NOT NULL,
    booking_reference TEXT NOT NULL UNIQUE,
    visit_date        DATE NOT NULL,
    visit_time        TEXT,                         -- HH:MM
    visitor_count     INTEGER NOT NULL DEFAULT 1 CHECK (visitor_count > 0),
    ticket_type       TEXT NOT NULL DEFAULT 'adult',
    amount            NUMERIC(10,2) NOT NULL DEFAULT 0,
    currency          TEXT NOT NULL DEFAULT 'INR',
    status            booking_status NOT NULL DEFAULT 'pending_payment',
    payment_id        TEXT,                         -- Razorpay payment ID
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ
);

-- ─── Tickets ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tickets (
    id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id     UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    qr_token       TEXT NOT NULL UNIQUE DEFAULT uuid_generate_v4()::TEXT,
    ticket_number  TEXT NOT NULL UNIQUE,
    status         TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','used','cancelled')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Chat Sessions ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chat_sessions (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    language    TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','hi','mr','fr')),
    title       TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ
);

-- ─── Chat Messages ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chat_messages (
    id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id       UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role             TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content          TEXT NOT NULL,
    language         TEXT NOT NULL DEFAULT 'en',
    ai_response_json JSONB,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Indexes ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_trips_user_id ON trips(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_museum_enrichment_place_id ON museum_enrichment(google_place_id);
CREATE INDEX IF NOT EXISTS idx_itineraries_trip_id ON itineraries(trip_id);

-- ─── Row Level Security ───────────────────────────────────
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE itineraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE museum_enrichment ENABLE ROW LEVEL SECURITY;

-- Profiles: users see only their own
CREATE POLICY "profiles_own" ON profiles FOR ALL USING (auth.uid() = id);

-- Trips: users see only their own
CREATE POLICY "trips_own" ON trips FOR ALL USING (auth.uid() = user_id OR user_id IS NULL);

-- Itineraries: via trip ownership
CREATE POLICY "itineraries_via_trip" ON itineraries FOR ALL
    USING (EXISTS (SELECT 1 FROM trips WHERE trips.id = itineraries.trip_id AND (trips.user_id = auth.uid() OR trips.user_id IS NULL)));

-- Bookings: users see only their own
CREATE POLICY "bookings_own" ON bookings FOR ALL USING (auth.uid() = user_id);

-- Tickets: via booking ownership
CREATE POLICY "tickets_via_booking" ON tickets FOR ALL
    USING (EXISTS (SELECT 1 FROM bookings WHERE bookings.id = tickets.booking_id AND bookings.user_id = auth.uid()));

-- Chat sessions: users see their own, anonymous sessions visible to anyone with the ID
CREATE POLICY "chat_sessions_own" ON chat_sessions FOR ALL USING (auth.uid() = user_id OR user_id IS NULL);

-- Chat messages: via session access
CREATE POLICY "chat_messages_via_session" ON chat_messages FOR ALL
    USING (EXISTS (SELECT 1 FROM chat_sessions WHERE chat_sessions.id = chat_messages.session_id AND (chat_sessions.user_id = auth.uid() OR chat_sessions.user_id IS NULL)));

-- Museum enrichment: read-only for everyone, write via service role (backend only)
CREATE POLICY "enrichment_read" ON museum_enrichment FOR SELECT USING (true);

-- ─── Seed: Major Indian Museum Enrichment Data ───────────
-- CSMVS Mumbai — Google Place ID: ChIJWRpPGsXDX14RUmD5JiJzA0I
-- Actual Place IDs should be verified with real API calls
-- These are representative examples

INSERT INTO museum_enrichment (google_place_id, museum_name, description, ticket_price_adult, ticket_price_child, ticket_price_senior, currency, free_entry, booking_url)
VALUES
    ('ChIJG_BxlVnDX14Ro0jS0eHBivA', 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya',
     'One of India''s premier museums, CSMVS houses over 50,000 artefacts spanning art, archaeology, and natural history. The Indo-Saracenic building itself is a heritage landmark.',
     200, 50, 100, 'INR', false, 'https://csmvs.in'),
    ('ChIJVVVnkDWFyzsRSuOKD3_ZxIY', 'National Museum New Delhi',
     'India''s largest museum with a collection spanning 5,000 years of Indian cultural heritage, featuring sculptures, paintings, textiles, and ancient artifacts.',
     600, 250, 300, 'INR', false, 'https://nationalmuseumindia.gov.in'),
    ('ChIJH9_LTdFFDDkRHdCB71eNX2s', 'Indian Museum Kolkata',
     'Established in 1814, the Indian Museum is the oldest and largest museum in India with rare collections of antiques, armour, ornaments, fossils, and Mughal paintings.',
     50, 20, 25, 'INR', false, 'https://indianmuseumkolkata.org'),
    ('ChIJK-OXaKVvBDkRKm3uW9sKlYo', 'Government Museum Chennai',
     'One of the largest museums in India with an extensive collection of bronze sculptures, Roman antiquities, coins, and a natural history section.',
     15, 5, 10, 'INR', false, null),
    ('ChIJo9eTD0eKwjsRE5DBSGH0cSA', 'Salar Jung Museum Hyderabad',
     'Houses the personal collection of Salar Jung III — over 43,000 artefacts collected from across the world including sculptures, paintings, textiles, and manuscripts.',
     120, 15, 60, 'INR', false, 'https://salarjungmuseum.in')
ON CONFLICT (google_place_id) DO NOTHING;

-- ============================================================
-- OSM MIGRATION (run this after the initial schema)
-- Adds external_id + provider columns to museum_enrichment.
-- Preserves all existing Google Places records (backwards compatible).
-- ============================================================

-- Add provider field — tracks which data source owns this enrichment record
ALTER TABLE museum_enrichment
    ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'google_places'
    CHECK (provider IN ('google_places', 'osm', 'manual'));

-- Add external_id — stable provider-specific ID (e.g. 'osm:node:12345')
ALTER TABLE museum_enrichment
    ADD COLUMN IF NOT EXISTS external_id TEXT;

-- Unique constraint on external_id for OSM records
CREATE UNIQUE INDEX IF NOT EXISTS museum_enrichment_external_id_idx
    ON museum_enrichment (external_id)
    WHERE external_id IS NOT NULL;

-- Make google_place_id no longer strictly required (OSM records have no Place ID)
-- We keep the column and its data — just make it nullable
ALTER TABLE museum_enrichment
    ALTER COLUMN google_place_id DROP NOT NULL;

-- ─── Sample OSM enrichment records ─────────────────────────
-- Add curated data for well-known Indian museums using their OSM IDs.
-- Run `GET /api/museums/nearby?lat=18.923&lng=72.833&radius=5000`
-- to find live OSM IDs for CSMVS, National Museum etc. and fill these in.
-- Format: osm:node:<id> | osm:way:<id> | osm:relation:<id>

INSERT INTO museum_enrichment
    (museum_name, provider, external_id, description,
     ticket_price_adult, ticket_price_child, ticket_price_senior,
     currency, free_entry, booking_url)
VALUES
    ('Chhatrapati Shivaji Maharaj Vastu Sangrahalaya', 'osm', 'osm:way:REPLACE_WITH_REAL_OSM_ID',
     'One of India''s premier museums, CSMVS houses over 50,000 artefacts spanning art, archaeology, and natural history.',
     200, 50, 100, 'INR', false, 'https://csmvs.in'),
    ('National Museum New Delhi', 'osm', 'osm:way:REPLACE_WITH_REAL_OSM_ID',
     'India''s largest museum with a collection spanning 5,000 years of Indian cultural heritage.',
     600, 250, 300, 'INR', false, 'https://nationalmuseumindia.gov.in'),
    ('Indian Museum Kolkata', 'osm', 'osm:way:REPLACE_WITH_REAL_OSM_ID',
     'Established in 1814, the oldest and largest museum in India.',
     50, 20, 25, 'INR', false, 'https://indianmuseumkolkata.org'),
    ('Salar Jung Museum Hyderabad', 'osm', 'osm:way:REPLACE_WITH_REAL_OSM_ID',
     'Houses the personal collection of Salar Jung III — over 43,000 artefacts collected from across the world.',
     120, 15, 60, 'INR', false, 'https://salarjungmuseum.in')
ON CONFLICT DO NOTHING;

-- NOTE: Replace 'REPLACE_WITH_REAL_OSM_ID' with actual OSM IDs discovered at runtime.
-- Use: GET /api/museums/nearby?lat=<lat>&lng=<lng>&radius=5000
-- The returned museum.id field contains the osm:type:id string to use here.
