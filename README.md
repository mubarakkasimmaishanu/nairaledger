# Mini Transaction Management Platform

Full-stack transaction management application built with React, Node.js, Express, and MySQL.

- **Live App:** https://pantera-transaction-platform-client.vercel.app
- **Repository:** https://github.com/mubarakkasimmaishanu/pantera-transaction-platform

## Demo Login Credentials

You can register a new user account directly on the app, or sign in with the seeded test accounts below:

| Role | Email | Password | Account Number |
|---|---|---|---|
| Admin | `admin@pantera.demo` | `Admin@1234` | `1000000001` |
| User 1 | `mubarak@pantera.demo` | `User@1234` | `2048591023` |
| User 2 | `amina@pantera.demo` | `User@1234` | `2093847561` |

## Setup Instructions

Requirements: Node.js 18+ and MySQL 8.0+ (or MariaDB 10.4+).

1. Clone the repository and install packages:
   ```bash
   git clone https://github.com/mubarakkasimmaishanu/pantera-transaction-platform.git
   cd pantera-transaction-platform
   npm install
   ```
2. Copy `.env.example` to `.env` and update your MySQL credentials:
   ```bash
   cp .env.example .env
   ```
3. Create the database tables and seed the test accounts:
   ```bash
   npm run seed
   ```
4. Run the backend API (`http://localhost:4000`) and frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
5. Run API tests:
   ```bash
   npm test
   ```

## Architecture

- `client/` - React + Vite frontend (`AuthScreen`, `UserDashboard`, `AdminDashboard`, deposit/transfer/receipt modals).
- `server/config/db.js` - `mysql2/promise` connection pool for local MySQL and TLS cloud MySQL.
- `server/db/` - SQL table definitions (`users`, `wallets`, `transactions`, `admin_audit_logs`) and seed script.
- `server/middleware/` - JWT authentication, admin role check, and central error handler.
- `server/validators/schemas.js` - Request validation with Zod.
- `server/controllers/` - Business logic for authentication, wallet operations, transaction history, and admin controls.
- `api/index.js` - Express entry point for Vercel serverless deployment.

## API Endpoints

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server and database health check |
| `POST` | `/api/auth/register` | Public | Create user and 10-digit wallet |
| `POST` | `/api/auth/login` | Public | Authenticate user and issue JWT |
| `GET` | `/api/auth/me` | User | Current user and wallet balance |
| `GET` | `/api/wallet/summary` | User | Wallet balance, totals, and recent transactions |
| `GET` | `/api/wallet/lookup?identifier=` | User | Verify recipient by email or account number |
| `POST` | `/api/wallet/deposit` | User | Simulate a wallet deposit |
| `POST` | `/api/wallet/transfer` | User | Transfer funds to another user wallet |
| `GET` | `/api/transactions` | User | Filterable and paginated user transactions |
| `GET` | `/api/transactions/:reference` | User/Admin | Single transaction details and balances |
| `GET` | `/api/admin/overview` | Admin | Platform totals and user counts |
| `GET` | `/api/admin/users` | Admin | List and search users |
| `PATCH` | `/api/admin/users/:id/status` | Admin | Freeze or activate a user account |
| `GET` | `/api/admin/transactions` | Admin | View and filter all platform transactions |

## Technical Decisions

- **Database transactions and row locking:** User registration, deposits, and transfers run inside MySQL transactions (`BEGIN` / `COMMIT` / `ROLLBACK`). For user-to-user transfers, both wallet rows are locked with `SELECT ... FOR UPDATE` sorted by `wallet.id ASC` to prevent double-spending and deadlocks when concurrent transfers occur.
- **Currency precision:** Amounts are stored as `DECIMAL(15, 2)` in MySQL and calculated in integer kobo (`Math.round(amount * 100)`) on the server to avoid JavaScript floating-point rounding errors.
- **Idempotency on mutations:** Deposit and transfer endpoints accept an `X-Idempotency-Key` header backed by a unique index on `transactions.idempotency_key` so retried requests do not duplicate charges.
- **Ledger auditability:** Each transaction stores `balance_before` and `balance_after` values for the affected wallets so historical balances remain verifiable.
- **Authentication and account status:** Passwords are hashed with `bcryptjs`, requests are validated with Zod, and the JWT middleware checks the user's current database status so frozen accounts lose access immediately.
