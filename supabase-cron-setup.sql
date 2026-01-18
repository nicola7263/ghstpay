-- ============================================
-- JPYC PAY - Supabase pg_cron セットアップ
-- ============================================
-- このSQLは supabase-init.sql を実行した後に実行してください
-- Vercelへのデプロイ完了後に設定してください
-- ============================================

-- ========================================
-- 1. 拡張機能を有効化 (ProプランかTeamプランで利用可能)
-- ========================================
-- 注意: Supabase Free プランでも pg_net と pg_cron は利用可能です
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ========================================
-- 2. Vault にシークレットを保存
-- ========================================
-- 以下の値を実際の値に置き換えてから実行してください！

-- Vercel URL (デプロイ後のURL)
-- 例: https://jpyc-pay-abc123.vercel.app
SELECT vault.create_secret(
    'https://YOUR-APP.vercel.app',  -- ← ここを変更！
    'vercel_url'
);

-- Cron認証シークレット (Vercelの環境変数 CRON_SECRET と同じ値)
SELECT vault.create_secret(
    'your-cron-secret-here',  -- ← ここを変更！
    'cron_secret'
);

-- ========================================
-- 3. 支払い確認ジョブ (5分毎)
-- ========================================
-- Webhookのバックアップとして、processing状態の支払いをチェック
SELECT cron.schedule(
    'verify-pending-payments',
    '*/5 * * * *',  -- 5分毎
    $$
    SELECT net.http_post(
        url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vercel_url') || '/api/cron/verify-payments',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
        ),
        body := jsonb_build_object(
            'trigger', 'pg_cron',
            'timestamp', now()
        )
    ) AS request_id;
    $$
);

-- ========================================
-- 4. 期限切れ支払いのクリーンアップ (毎日3時)
-- ========================================
SELECT cron.schedule(
    'cleanup-expired-payments',
    '0 3 * * *',  -- 毎日午前3時 (UTC)
    $$
    UPDATE payment_requests 
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'pending' 
    AND expires_at < NOW() - INTERVAL '1 hour';
    $$
);

-- ========================================
-- 5. スタック支払いをfailedに (毎時)
-- ========================================
SELECT cron.schedule(
    'mark-stale-payments-failed',
    '0 * * * *',  -- 毎時0分
    $$
    UPDATE payment_requests 
    SET status = 'failed', updated_at = NOW()
    WHERE status = 'processing' 
    AND updated_at < NOW() - INTERVAL '1 hour'
    AND tx_hash IS NULL
    AND user_op_hash IS NULL;
    $$
);

-- ========================================
-- 確認用クエリ
-- ========================================
-- スケジュールされたジョブを確認
SELECT jobid, jobname, schedule, command FROM cron.job;

-- ジョブ実行履歴を確認 (問題があればここで確認)
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;

-- ========================================
-- ジョブの削除（必要な場合）
-- ========================================
-- SELECT cron.unschedule('verify-pending-payments');
-- SELECT cron.unschedule('cleanup-expired-payments');
-- SELECT cron.unschedule('mark-stale-payments-failed');
