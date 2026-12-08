# Pantera Wallet — Mini Transaction Management Platform

A full-stack wallet and transaction ledger engineered with **React (Vite + custom CSS tokens)**, **Node.js & Express**, and **MySQL (InnoDB ACID Transactions)**.

---

## Live Demo & Seeded Test Accounts

- **GitHub Repository:** https://github.com/mubarakkasimmaishanu/pantera-transaction-platform
- **Live Deployment:** *(Deploying on Vercel)*

After running `npm run seed`, the following accounts are available for instant evaluation (also accessible via 1-click demo buttons on the login screen):

| Role | Email | Password | Wallet Account # | Starting Balance |
|---|---|---|---|---|
| **System Admin** | `admin@pantera.demo` | `Admin@1234` | `1000000001` | `₦250,000.00` |
| **User 1** | `mubarak@pantera.demo` | `User@1234` | `2048591023` | `₦145,500.00` |
| **User 2** | `amina@pantera.demo` | `User@1234` | `2093847561` | `₦82,000.00` |

---

## Core Capabilities

1. **Authentication & Atomic Wallet Provisioning:** Registration hashes credentials with `bcryptjs` (12 rounds) and atomically provisions a unique 10-digit NGN wallet inside a single MySQL transaction.
2. **Wallet Dashboard & Analytics:** Real-time wallet balance, copyable 10-digit account number, total inflows, total outflows, and ledger activity count.
3. **Deposit Simulation & User-to-User Transfers:**
   - Instant beneficiary verification (`GET /api/wallet/lookup`) by email or 10-digit wallet account number before confirming transfer.
   - Deadlock-free `SELECT ... FOR UPDATE` row locking and idempotency keys (`X-Idempotency-Key`) preventing duplicate debits or double-funding.
4. **Transaction History & Receipt Details:** Paginated, searchable, and filterable ledger (`All`, `Deposits`, `Transfers In`, `Transfers Out`) with a full receipt drawer displaying immutable `balance_before` and `balance_after` snapshots.
5. **Admin Governance Console:** Role-protected overview of total platform wallet float, deposit/transfer volumes, searchable user directory with **Freeze / Activate** account controls, platform-wide transaction monitor, and immutable `admin_audit_logs`.

---

## System Architecture

```mermaid
flowchart LR
    Client["React + Vite + Tailwind SPA"] -->|Bearer JWT + X-Idempotency-Key| API["Node.js + Express REST API"]
    API -->|Zod Schema Validation & Rate Limiting| Controllers["Auth / Wallet / Tx / Admin Controllers"]
    Controllers -->|InnoDB ACID & SELECT FOR UPDATE| DB[("MySQL Database\nusers • wallets • transactions • admin_audit_logs")]
```

### Project Structure

```text
pantera-transaction-platform/
├── api/
│   └── index.js                     # Serverless Express entrypoint (Vercel deployment)
├── server/
│   ├── app.js                       # Express app, CORS, Helmet, static serving & error middleware
│   ├── index.js                     # Local Node HTTP server entrypoint
│   ├── config/db.js                 # mysql2/promise connection pool (Local XAMPP & Cloud SSL)
│   ├── db/
│   │   ├── schema.sql               # Normalized InnoDB tables, foreign keys & compound indexes
│   │   └── seed.js                  # Auto-creates DB, runs schema & seeds demo accounts
│   ├── middleware/
│   │   ├── auth.js                  # JWT verification, live account-freeze check & Admin RBAC
│   │   └── errorHandler.js          # Centralized structured JSON error formatting
│   ├── validators/schemas.js        # Strict Zod input & monetary validation schemas
│   ├── utils/money.js               # Integer kobo arithmetic & reference generators
│   ├── controllers/                 # authController, walletController, transactionController, adminController
│   ├── routes/index.js              # Rate-limited REST endpoints
│   └── tests/api.test.js            # End-to-end automated integration test suite
└── client/
    ├── src/
    │   ├── context/AuthContext.jsx  # Session & wallet state management
    │   ├── lib/api.js               # Fetch wrapper, idempotency keys & NGN formatters
    │   └── components/              # AuthScreen, UserDashboard, AdminDashboard & Transaction Modals
    └── vite.config.js
```

---

## Local Setup Instructions

### Prerequisites
- **Node.js** `v18+`
- **MySQL 8.0+** or **XAMPP MariaDB 10.4+** running locally on port `3306`

### 1. Install Dependencies

```bash
npm install
npm --prefix client install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and adjust MySQL credentials if needed (defaults match standard XAMPP `root` with empty password):

```bash
cp .env.example .env
```

### 3. Initialize Database & Seed Demo Data

```bash
npm run seed
```

*(Automatically creates the `pantera_transactions` database, runs `server/db/schema.sql`, and seeds the Admin + 2 User demo wallets.)*

### 4. Start Development Servers

```bash
npm run dev
```

- **Frontend UI:** `http://localhost:5173`
- **Backend API:** `http://localhost:4000/api/health`

### 5. Run Automated Integration Tests

```bash
npm test
```

---

## REST API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | API & MySQL connectivity health check |
| `POST` | `/api/auth/register` | Public | Register user & atomically provision 10-digit NGN wallet |
| `POST` | `/api/auth/login` | Public | Authenticate user and return signed JWT + wallet snapshot |
| `GET` | `/api/auth/me` | Auth | Fetch current authenticated user & live wallet state |
| `GET` | `/api/wallet/summary` | Auth | Fetch balance, inflows, outflows, tx count & recent activity |
| `GET` | `/api/wallet/lookup?identifier=` | Auth | Resolve recipient name & account number prior to transfer |
| `POST` | `/api/wallet/deposit` | Auth | Simulate idempotent wallet funding inside ACID transaction |
| `POST` | `/api/wallet/transfer` | Auth | Execute atomic, deadlock-free user-to-user wallet transfer |
| `GET` | `/api/transactions` | Auth | Paginated, filterable & searchable user transaction history |
| `GET` | `/api/transactions/:reference` | Auth | Full transaction receipt with before/after ledger balances |
| `GET` | `/api/admin/overview` | Admin | Platform-wide liquidity, transaction volume & audit logs |
| `GET` | `/api/admin/users` | Admin | Searchable & filterable user/wallet management list |
| `PATCH` | `/api/admin/users/:id/status` | Admin | Freeze or activate a user account and record an audit log |
| `GET` | `/api/admin/transactions` | Admin | Monitor and search all transactions across the entire platform |

---

## Key Technical Decisions

1. **Deadlock-Free P2P Row Locking (`ORDER BY id ASC FOR UPDATE`):**  
   When User A transfers to User B while User B simultaneously transfers to User A, locking sender-then-recipient in request order can cause a database deadlock. `walletController.transferFunds` acquires exclusive InnoDB row locks on both wallets in deterministic ascending primary-key order (`WHERE id IN (?, ?) ORDER BY id ASC FOR UPDATE`), eliminating deadlocks and race-condition double-spends.
2. **Integer Minor-Unit (Kobo) Arithmetic + `DECIMAL(15, 2)` Storage:**  
   IEEE-754 floating-point math in JavaScript (`0.1 + 0.2 !== 0.3`) corrupts financial balances over time. All balance validations and mutations convert Naira values to integer kobo (`Math.round(amount * 100)`) before persisting to exact `DECIMAL(15, 2)` columns in MySQL.
3. **Idempotency Keys (`X-Idempotency-Key`):**  
   Unstable mobile networks often cause duplicate POST retries or double taps. Both `/api/wallet/deposit` and `/api/wallet/transfer` accept an idempotency key backed by a `UNIQUE` MySQL index (`transactions.idempotency_key`), safely returning the original transaction receipt on retry instead of double-charging.
4. **Immutable Audit Snapshots (`balance_before` / `balance_after`):**  
   Every ledger entry records both `sender_balance_before/after` and `recipient_balance_before/after` at commit time, enabling instant discrepancy auditing without replaying historical rows.
5. **Immediate Session Enforcement on Account Freeze:**  
   Rather than trusting stale claims inside a JWT until expiry, the `authenticate` middleware verifies the user's live `status` in MySQL on each authenticated request—so an administrator freezing a compromised account cuts off API and transfer access immediately.
