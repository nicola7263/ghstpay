# JPYC PAY デプロイガイド

## 📋 事前準備

### 必要なアカウント
1. **Supabase** - https://supabase.com (無料プランでOK)
2. **Vercel** - https://vercel.com (無料プランでOK)
3. **Coinbase Developer Platform** - https://portal.cdp.coinbase.com

---

## 🗄️ Step 1: Supabaseセットアップ

### 1.1 新規プロジェクト作成
1. Supabaseダッシュボードで「New Project」をクリック
2. プロジェクト名: `jpyc-pay` (任意)
3. Database Password: 強力なパスワードを設定
4. Region: `Northeast Asia (Tokyo)` を推奨

### 1.2 データベーススキーマ適用
1. プロジェクト作成後、左メニューの「SQL Editor」を開く
2. **`supabase-init.sql`** の内容を貼り付けて実行
   - ⚠️ `supabase-schema.sql` ではなく `supabase-init.sql` を使ってください（警告が出ません）

### 1.3 API認証情報を取得
1. 左メニュー「Project Settings」→「API」を開く
2. 以下の値をメモ:
   - **Project URL**: `https://xxxxx.supabase.co`
   - **anon/public key**: `eyJhbGciOiJIUzI1NiIsInR...`

### 1.4 Realtime有効化確認
1. 左メニュー「Database」→「Replication」
2. `payment_requests` テーブルのRealtimeがオンになっていることを確認

---

## 🔷 Step 2: Coinbase CDPセットアップ

### 2.1 プロジェクト作成
1. https://portal.cdp.coinbase.com にログイン
2. 「Create Project」をクリック
3. プロジェクト名: `JPYC PAY` (任意)

### 2.2 Project IDを取得
1. プロジェクト設定から「Project ID」をコピー

### 2.3 Webhook設定 (オプション、推奨)
1. 左メニュー「Webhooks」を開く
2. 「Create Webhook」をクリック
3. 設定:
   - **URL**: `https://your-app.vercel.app/api/webhook/cdp` (Vercelデプロイ後に設定)
   - **Events**: 
     - `evm.smart_contract_event`
     - `evm.user_operation_included`
     - `evm.transaction_confirmed`
   - **Networks**: `ethereum-sepolia` (テスト用)
   - **Contract Address**: `0xA2a4Ff0d1a1855929f74f582c0148d0Dcc4F9c0b` (Sepoliaのルーターアドレス)

4. 「Webhook Secret」をメモ

---

## ▲ Step 3: Vercelデプロイ

### 3.1 GitHubリポジトリ準備
```bash
cd /Users/TAIKI/Desktop/jpyc
git add .
git commit -m "Deploy to Vercel"
git push origin main  # または git push
```

### 3.2 Vercelインポート
1. https://vercel.com にログイン
2. 「Add New...」→「Project」
3. GitHubリポジトリを選択してインポート

### 3.3 環境変数設定
インポート画面で以下の環境変数を追加:

| Name | Value |
|------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGciOiJIUzI1NiIs...` |
| `NEXT_PUBLIC_CDP_PROJECT_ID` | CDPのProject ID |
| `CDP_WEBHOOK_SECRET` | Webhookのシークレット (任意) |
| `CRON_SECRET` | 任意の文字列 (例: `jpyc-cron-abc123`) |

### 3.4 デプロイ
「Deploy」をクリック

### 3.5 ドメイン確認
デプロイ完了後、アサインされたURLをメモ:
```
https://jpyc-pay-xxxxx.vercel.app
```

---

## ⏰ Step 4: Supabase pg_cron設定 (推奨)

Vercel Hobbyプランではcronが1日1回に制限されています。
**代わりにSupabase pg_cronを使って5分毎にポーリング**します。

### 4.1 `supabase-cron-setup.sql` を編集
ファイルを開いて、以下の値を実際の値に置き換えてください:
- `https://YOUR-APP.vercel.app` → 実際のVercel URL
- `your-cron-secret-here` → Vercelに設定した `CRON_SECRET` の値

### 4.2 SQLを実行
Supabase SQL Editorで `supabase-cron-setup.sql` を実行

### 4.3 確認
```sql
-- スケジュールされたジョブを確認
SELECT jobid, jobname, schedule FROM cron.job;
```

---

## 🔒 Step 5: CDP Webhook URLを更新

Vercelへのデプロイが完了したら:

1. CDP Portal → Webhooks
2. 作成したWebhookを編集
3. URLを実際のVercel URLに更新:
   ```
   https://jpyc-pay-xxxxx.vercel.app/api/webhook/cdp
   ```

---

## ✅ Step 6: 動作確認

### 6.1 ヘルスチェック
ブラウザで以下のURLにアクセス:
- `https://your-app.vercel.app/api/webhook/cdp` → `{"status":"ok"...}` が返ればOK

### 6.2 支払いフロー確認
1. アプリにアクセス: `https://your-app.vercel.app`
2. CDPでログイン
3. マーチャント登録テスト
4. 支払いQRコード生成テスト
5. 支払い実行テスト (Sepolia JPYCが必要)

---

## 🔧 トラブルシューティング

### ビルドエラー
```bash
# ローカルでビルドテスト
npm run build
```

### Webhook受信確認
Vercelダッシュボード → Logs でWebhookリクエストを確認

### 支払いがcompleteにならない
1. Cronジョブが動作しているか確認
2. Supabase SQL Editorで:
   ```sql
   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;
   ```

### Realtime更新が来ない
1. Supabase → Database → Replication を確認
2. `payment_requests` のRealtimeがオンか確認

---

## 📁 ファイル構成

```
jpyc/
├── src/
│   ├── app/
│   │   └── api/
│   │       ├── webhook/cdp/route.ts    # CDP Webhook受信
│   │       ├── cron/verify-payments/   # Cronバックアップ
│   │       ├── payment-request/        # 支払いリクエストAPI
│   │       ├── merchants/              # マーチャントAPI
│   │       └── merchant-auth/          # マーチャント認証API
│   ├── hooks/
│   │   ├── usePayment.ts               # 支払い処理Hook
│   │   └── useMerchantAuth.ts          # マーチャント認証Hook
│   └── lib/
│       ├── supabase.ts                 # Supabaseクライアント
│       └── onchain.ts                  # オンチェーン確認
├── contracts/                          # スマートコントラクト
├── supabase-schema.sql                 # DBスキーマ
├── supabase-cron-setup.sql            # Cronジョブ設定
├── vercel.json                        # Vercel設定
└── .env.example                       # 環境変数テンプレート
```

---

## 💡 本番デプロイ時の追加考慮事項

1. **カスタムドメイン設定** (Vercel)
2. **Supabase RLSポリシーの厳格化**
3. **Ethereum/Polygon Mainnetへのコントラクトデプロイ**
4. **CDPでMainnetも有効化**
5. **Rate Limiting追加** (Vercel Edge Config等)
