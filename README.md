# GHST Pay 👻

A decentralized cryptocurrency payment terminal powered by GHST token on Base network.

## Features

- 🏪 **Merchant Dashboard** - Register and manage your merchant account
- 💳 **QR Code Payments** - Generate payment QR codes for customers
- 🔄 **Real-time Updates** - Instant payment status tracking with Supabase
- 🔐 **Wallet Authentication** - Secure signature-based authentication
- ⛓️ **Base Network** - Built on Base for fast, low-cost transactions

## Tech Stack

- **Frontend**: Next.js 16, React 19, TypeScript
- **Styling**: Tailwind CSS 4
- **Blockchain**: Viem, Wagmi, Coinbase CDP
- **Backend**: Supabase (PostgreSQL + Realtime)
- **Deployment**: Vercel

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Coinbase Developer Platform account
- Supabase account

### Installation

```bash
# Install dependencies
npm install

# Copy environment variables
cp .env.example .env

# Configure your environment variables
# See .env.example for required variables
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser.

### Build

```bash
npm run build
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_CDP_PROJECT_ID` | Coinbase CDP Project ID |
| `CDP_API_KEY_ID` | Coinbase CDP API Key ID |
| `CDP_SECRET` | Coinbase CDP Secret |
| `SERVER_SECRET` | Server secret for payment signing |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |

## License

MIT
