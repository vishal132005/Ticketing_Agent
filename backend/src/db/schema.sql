-- ============================================================
-- MUSE Database Schema — Supabase (PostgreSQL)
-- Run this in Supabase SQL Editor: Dashboard → SQL Editor → New query
-- Safe to run repeatedly (fully idempotent).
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
-- Supports both email/password and Google OAuth (and any other OAuth provider).
-- SECURITY DEFINER so it runs as the function owner (postgres superuser, BYPASSRLS).
-- SET search_path = public is REQUIRED by Supabase's hardened security model;
-- without it a SECURITY DEFINER function cannot resolve unqualified table names
-- and Supabase reports: "Database error saving new user".
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, avatar_url)
    VALUES (
        NEW.id,
        -- auth.users.email is always populated by Supabase for both OAuth and email flows
        NEW.email,
        -- full_name: prefer explicit metadata key, fall back to 'name' (Google), then derive from email
        COALESCE(
            NEW.raw_user_meta_data->>'full_name',
            NEW.raw_user_meta_data->>'name',
            split_part(NEW.email, '@', 1)
        ),
        -- avatar_url: prefer explicit key, fall back to Google's 'picture' key
        COALESCE(
            NEW.raw_user_meta_data->>'avatar_url',
            NEW.raw_user_meta_data->>'picture'
        )
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public;  -- Required: resolves 'public.profiles' in hardened Supabase env

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ─── Museum Enrichment ────────────────────────────────────
-- Supplements OSM / Places data with curated ticket prices, descriptions
CREATE TABLE IF NOT EXISTS museum_enrichment (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    google_place_id       TEXT UNIQUE,
    provider              TEXT NOT NULL DEFAULT 'google_places' CHECK (provider IN ('google_places', 'osm', 'manual')),
    external_id           TEXT,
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
    
    -- Verified Official Data Extensions
    official_website      TEXT,
    official_booking_url  TEXT,
    official_events_url   TEXT,
    galleries             TEXT[],
    opening_hours         TEXT[],
    photography_rules     TEXT,
    events_json           JSONB,
    last_verified_at      TIMESTAMPTZ,
    is_partner            BOOLEAN NOT NULL DEFAULT false,
    
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ
);

-- Ensure all columns exist if museum_enrichment was created previously with an older schema
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'google_places' CHECK (provider IN ('google_places', 'osm', 'manual'));
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS external_id TEXT;
ALTER TABLE museum_enrichment ALTER COLUMN google_place_id DROP NOT NULL;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS official_website TEXT;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS official_booking_url TEXT;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS official_events_url TEXT;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS galleries TEXT[];
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS opening_hours TEXT[];
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS photography_rules TEXT;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS events_json JSONB;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ;
ALTER TABLE museum_enrichment ADD COLUMN IF NOT EXISTS is_partner BOOLEAN NOT NULL DEFAULT false;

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
-- Safely create booking_status enum without failing if it already exists
DO $$ BEGIN
    CREATE TYPE booking_status AS ENUM (
        'pending_confirmation',
        'pending_payment',
        'confirmed',
        'used',
        'cancelled',
        'refunded'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Ensure all enum values are present if the type already existed previously
DO $$ BEGIN
    ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'pending_confirmation';
    ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'pending_payment';
    ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'confirmed';
    ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'used';
    ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'cancelled';
    ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'refunded';
EXCEPTION
    WHEN others THEN null;
END $$;

CREATE TABLE IF NOT EXISTS bookings (
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    museum_id         TEXT NOT NULL,               -- OSM ID (e.g. osm:way:123) or Google Place ID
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

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_id TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT;

-- ─── Payments ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
    id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id            UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    user_id               UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    razorpay_order_id     TEXT NOT NULL,
    razorpay_payment_id   TEXT,
    razorpay_signature    TEXT,
    amount                NUMERIC(10,2) NOT NULL,
    currency              TEXT NOT NULL DEFAULT 'INR',
    status                TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'captured', 'failed', 'refunded')),
    gateway               TEXT NOT NULL DEFAULT 'razorpay',
    error_code            TEXT,
    error_description     TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ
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
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    language          TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','hi','mr','fr')),
    title             TEXT,
    active_museum_id  TEXT,                          -- OSM museum ID to restore context (e.g. "osm:way:12345")
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ
);

-- Ensure active_museum_id exists if chat_sessions was previously created
ALTER TABLE chat_sessions ADD COLUMN IF NOT EXISTS active_museum_id TEXT;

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
CREATE INDEX IF NOT EXISTS idx_payments_booking_id ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_razorpay_order_id ON payments(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_payments_razorpay_payment_id ON payments(razorpay_payment_id);
CREATE UNIQUE INDEX IF NOT EXISTS museum_enrichment_external_id_idx ON museum_enrichment (external_id) WHERE external_id IS NOT NULL;

-- ─── Row Level Security ───────────────────────────────────
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE itineraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE museum_enrichment ENABLE ROW LEVEL SECURITY;

-- Profiles RLS — per-operation policies instead of a single FOR ALL.
DROP POLICY IF EXISTS "profiles_own" ON profiles;
DROP POLICY IF EXISTS "profiles_select_own" ON profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
DROP POLICY IF EXISTS "profiles_delete_own" ON profiles;

CREATE POLICY "profiles_select_own" ON profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_delete_own" ON profiles
    FOR DELETE USING (auth.uid() = id);

-- Trips: users see only their own
DROP POLICY IF EXISTS "trips_own" ON trips;
CREATE POLICY "trips_own" ON trips FOR ALL USING (auth.uid() = user_id OR user_id IS NULL);

-- Itineraries: via trip ownership
DROP POLICY IF EXISTS "itineraries_via_trip" ON itineraries;
CREATE POLICY "itineraries_via_trip" ON itineraries FOR ALL
    USING (EXISTS (SELECT 1 FROM trips WHERE trips.id = itineraries.trip_id AND (trips.user_id = auth.uid() OR trips.user_id IS NULL)));

-- Bookings: users see only their own
DROP POLICY IF EXISTS "bookings_own" ON bookings;
CREATE POLICY "bookings_own" ON bookings FOR ALL USING (auth.uid() = user_id);

-- Tickets: via booking ownership
DROP POLICY IF EXISTS "tickets_via_booking" ON tickets;
CREATE POLICY "tickets_via_booking" ON tickets FOR ALL
    USING (EXISTS (SELECT 1 FROM bookings WHERE bookings.id = tickets.booking_id AND bookings.user_id = auth.uid()));

-- Payments: users see only their own
DROP POLICY IF EXISTS "payments_own" ON payments;
CREATE POLICY "payments_own" ON payments FOR ALL USING (auth.uid() = user_id);

-- Chat sessions: users see their own, anonymous sessions visible to anyone with the ID
DROP POLICY IF EXISTS "chat_sessions_own" ON chat_sessions;
CREATE POLICY "chat_sessions_own" ON chat_sessions FOR ALL USING (auth.uid() = user_id OR user_id IS NULL);

-- Chat messages: via session access
DROP POLICY IF EXISTS "chat_messages_via_session" ON chat_messages;
CREATE POLICY "chat_messages_via_session" ON chat_messages FOR ALL
    USING (EXISTS (SELECT 1 FROM chat_sessions WHERE chat_sessions.id = chat_messages.session_id AND (chat_sessions.user_id = auth.uid() OR chat_sessions.user_id IS NULL)));

-- Museum enrichment: read-only for everyone, write via service role (backend only)
DROP POLICY IF EXISTS "enrichment_read" ON museum_enrichment;
CREATE POLICY "enrichment_read" ON museum_enrichment FOR SELECT USING (true);

-- ─── Seed: Major Indian Museum Enrichment Data ───────────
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
