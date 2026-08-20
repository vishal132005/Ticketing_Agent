-- ============================================================
-- Migration: 002_razorpay_payments.sql
-- Adds payments table and razorpay_order_id column to bookings
-- Safe to run repeatedly (fully idempotent)
-- ============================================================

-- Add razorpay_order_id to bookings table if not present
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT;

-- Create payments table for payment records & transaction logs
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

-- Indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_payments_booking_id ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_razorpay_order_id ON payments(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_payments_razorpay_payment_id ON payments(razorpay_payment_id);

-- Enable RLS on payments
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

-- Users can only view their own payment records
DROP POLICY IF EXISTS "payments_own" ON payments;
CREATE POLICY "payments_own" ON payments FOR ALL USING (auth.uid() = user_id);
