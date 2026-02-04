-- ============================================
-- GHST PAY - Supabase初期セットアップ (新規プロジェクト用)
-- ============================================
-- このSQLは新規Supabaseプロジェクトで実行してください
-- 既存データを削除する破壊的な操作は含まれていません
-- ============================================

-- ========================================
-- 1. Payment Requests テーブル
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
  payment_token TEXT,
  token_used_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ========================================
-- 2. Merchants テーブル
-- ========================================
CREATE TABLE IF NOT EXISTS merchants (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  address TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  icon TEXT,
  is_registered_onchain BOOLEAN DEFAULT FALSE,
  chain_id INTEGER NOT NULL,
  auth_nonce TEXT,
  auth_nonce_expires_at TIMESTAMPTZ,
  last_signed_at TIMESTAMPTZ,
  session_token TEXT,
  session_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ========================================
-- 3. インデックス (高速クエリ用)
-- ========================================
CREATE INDEX IF NOT EXISTS idx_payment_requests_request_id ON payment_requests(request_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_payment_id ON payment_requests(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_requests_merchant ON payment_requests(merchant_address);
CREATE INDEX IF NOT EXISTS idx_payment_requests_payer ON payment_requests(payer_address);
CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON payment_requests(status);
CREATE INDEX IF NOT EXISTS idx_payment_requests_token ON payment_requests(payment_token);
CREATE INDEX IF NOT EXISTS idx_payment_requests_user_op ON payment_requests(user_op_hash);
CREATE INDEX IF NOT EXISTS idx_merchants_address ON merchants(address);
CREATE INDEX IF NOT EXISTS idx_merchants_session ON merchants(session_token);

-- ========================================
-- 4. Row Level Security (RLS) 有効化
-- ========================================
ALTER TABLE payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;

-- ========================================
-- 5. RLSポリシー - payment_requests
-- ========================================
-- 誰でも支払いリクエストを作成可能 (API経由)
CREATE POLICY "payment_requests_insert" ON payment_requests
  FOR INSERT WITH CHECK (true);

-- 誰でも支払いリクエストを参照可能 (QRコード読み取り用)
CREATE POLICY "payment_requests_select" ON payment_requests
  FOR SELECT USING (true);

-- 更新はAPI経由で検証するため許可
CREATE POLICY "payment_requests_update" ON payment_requests
  FOR UPDATE USING (true) WITH CHECK (true);

-- ========================================
-- 6. RLSポリシー - merchants
-- ========================================
-- 誰でもマーチャント情報を参照可能
CREATE POLICY "merchants_select" ON merchants
  FOR SELECT USING (true);

-- マーチャント登録はAPI経由
CREATE POLICY "merchants_insert" ON merchants
  FOR INSERT WITH CHECK (true);

-- 更新はAPI経由で検証
CREATE POLICY "merchants_update" ON merchants
  FOR UPDATE USING (true) WITH CHECK (true);

-- ========================================
-- 7. updated_at 自動更新トリガー
-- ========================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

CREATE TRIGGER update_payment_requests_updated_at
  BEFORE UPDATE ON payment_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_merchants_updated_at
  BEFORE UPDATE ON merchants
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ========================================
-- 8. Realtime有効化 (Supabaseダッシュボードでも設定可能)
-- ========================================
-- 注意: これはSupabaseのReplication設定でも有効化できます
-- Database → Replication → payment_requests を有効化
ALTER PUBLICATION supabase_realtime ADD TABLE payment_requests;

-- ========================================
-- 完了！
-- ========================================
-- セットアップ確認:
-- SELECT * FROM payment_requests LIMIT 1;
-- SELECT * FROM merchants LIMIT 1;
