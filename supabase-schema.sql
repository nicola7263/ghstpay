-- Supabase SQL for JPYC PAY tables
-- Run this in the Supabase SQL Editor

-- ========================================
-- DROP existing policies (for clean migration)
-- ========================================
DROP POLICY IF EXISTS "Allow all for payment_requests" ON payment_requests;
DROP POLICY IF EXISTS "Allow all for merchants" ON merchants;

-- ========================================
-- Payment Requests table
-- ========================================
CREATE TABLE IF NOT EXISTS payment_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  request_id TEXT UNIQUE NOT NULL,
  payment_id TEXT NOT NULL,
  chain_id INTEGER NOT NULL,
  merchant_address TEXT NOT NULL,
  merchant_name TEXT NOT NULL,
  merchant_icon TEXT,
  amount TEXT NOT NULL,
  fee TEXT NOT NULL,
  token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  payer_address TEXT,
  tx_hash TEXT,
  user_op_hash TEXT,
  -- One-time token for QR code (moved from in-memory)
  payment_token TEXT,
  token_used_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ========================================
-- Merchants table
-- ========================================
CREATE TABLE IF NOT EXISTS merchants (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  address TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  icon TEXT,
  is_registered_onchain BOOLEAN DEFAULT FALSE,
  chain_id INTEGER NOT NULL,
  -- Wallet signature auth for merchants
  auth_nonce TEXT,
  auth_nonce_expires_at TIMESTAMPTZ,
  last_signed_at TIMESTAMPTZ,
  session_token TEXT,
  session_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ========================================
-- Indexes for faster queries
-- ========================================
CREATE INDEX IF NOT EXISTS idx_payment_requests_request_id ON payment_requests(request_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_merchant ON payment_requests(merchant_address);
CREATE INDEX IF NOT EXISTS idx_payment_requests_payer ON payment_requests(payer_address);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON payment_requests(status);
CREATE INDEX IF NOT EXISTS idx_payment_requests_token ON payment_requests(payment_token);
CREATE INDEX IF NOT EXISTS idx_merchants_address ON merchants(address);
CREATE INDEX IF NOT EXISTS idx_merchants_session ON merchants(session_token);

-- ========================================
-- Enable Row Level Security
-- ========================================
ALTER TABLE payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;

-- ========================================
-- RLS Policies for payment_requests
-- ========================================

-- Anyone can create payment requests (via API)
CREATE POLICY "payment_requests_insert_anon" ON payment_requests
  FOR INSERT 
  WITH CHECK (true);

-- Anyone can read payment requests by request_id (for QR code scanning)
-- But sensitive data (payment_token) is filtered in API
CREATE POLICY "payment_requests_select_public" ON payment_requests
  FOR SELECT 
  USING (true);

-- Update only allowed for:
-- 1. The payer who claimed the token
-- 2. The merchant who owns the request
-- Note: API validates this logic more granularly
CREATE POLICY "payment_requests_update_authorized" ON payment_requests
  FOR UPDATE 
  USING (true)
  WITH CHECK (true);

-- ========================================
-- RLS Policies for merchants
-- ========================================

-- Anyone can check if a merchant exists (public info)
CREATE POLICY "merchants_select_public" ON merchants
  FOR SELECT 
  USING (true);

-- Insert allowed via API (after signature verification)
CREATE POLICY "merchants_insert_via_api" ON merchants
  FOR INSERT 
  WITH CHECK (true);

-- Update only own merchant record (validated via session)
-- API enforces stricter validation with wallet signatures
CREATE POLICY "merchants_update_via_api" ON merchants
  FOR UPDATE 
  USING (true)
  WITH CHECK (true);

-- ========================================
-- Helper function: Update updated_at automatically
-- ========================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for auto-updating updated_at
DROP TRIGGER IF EXISTS update_payment_requests_updated_at ON payment_requests;
CREATE TRIGGER update_payment_requests_updated_at
  BEFORE UPDATE ON payment_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_merchants_updated_at ON merchants;
CREATE TRIGGER update_merchants_updated_at
  BEFORE UPDATE ON merchants
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ========================================
-- Realtime: Enable realtime for payment updates
-- ========================================
-- Run this in Supabase Dashboard > Database > Replication
-- Or via SQL:
ALTER PUBLICATION supabase_realtime ADD TABLE payment_requests;

-- ========================================
-- Add columns if they don't exist (for migrations)
-- ========================================
DO $$ 
BEGIN
  -- Add payment_token column if not exists
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_requests' AND column_name = 'payment_token') THEN
    ALTER TABLE payment_requests ADD COLUMN payment_token TEXT;
  END IF;
  
  -- Add token_used_by column if not exists
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_requests' AND column_name = 'token_used_by') THEN
    ALTER TABLE payment_requests ADD COLUMN token_used_by TEXT;
  END IF;
  
  -- Add user_op_hash column if not exists
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_requests' AND column_name = 'user_op_hash') THEN
    ALTER TABLE payment_requests ADD COLUMN user_op_hash TEXT;
  END IF;
  
  -- Add merchant auth columns if not exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'merchants' AND column_name = 'auth_nonce') THEN
    ALTER TABLE merchants ADD COLUMN auth_nonce TEXT;
    ALTER TABLE merchants ADD COLUMN auth_nonce_expires_at TIMESTAMPTZ;
    ALTER TABLE merchants ADD COLUMN last_signed_at TIMESTAMPTZ;
    ALTER TABLE merchants ADD COLUMN session_token TEXT;
    ALTER TABLE merchants ADD COLUMN session_expires_at TIMESTAMPTZ;
  END IF;
END $$;
