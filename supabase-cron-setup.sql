-- Supabase pg_cron setup for automatic payment verification
-- Run this in Supabase SQL Editor AFTER deploying to Vercel

-- Enable the required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Store the Vercel URL and cron secret in Vault
-- Replace these with your actual values:
SELECT vault.create_secret(
    'https://your-app.vercel.app', 
    'vercel_url'
);

SELECT vault.create_secret(
    'your-cron-secret-here', 
    'cron_secret'
);

-- Create a cron job to verify payments every 5 minutes
-- This serves as a backup to CDP webhooks
SELECT cron.schedule(
    'verify-pending-payments',
    '*/5 * * * *', -- Every 5 minutes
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

-- Create a cron job to clean up old expired payments (daily)
SELECT cron.schedule(
    'cleanup-expired-payments',
    '0 3 * * *', -- Daily at 3 AM
    $$
    UPDATE payment_requests 
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'pending' 
    AND expires_at < NOW() - INTERVAL '1 hour';
    $$
);

-- Create a cron job to mark stale processing payments as failed (hourly)
SELECT cron.schedule(
    'mark-stale-payments-failed',
    '0 * * * *', -- Every hour
    $$
    UPDATE payment_requests 
    SET status = 'failed', updated_at = NOW()
    WHERE status = 'processing' 
    AND updated_at < NOW() - INTERVAL '1 hour'
    AND tx_hash IS NULL
    AND user_op_hash IS NULL;
    $$
);

-- View scheduled jobs
SELECT * FROM cron.job;

-- To unschedule a job:
-- SELECT cron.unschedule('verify-pending-payments');

-- To view job history:
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 20;
