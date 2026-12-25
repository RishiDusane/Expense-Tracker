# Expense Tracker

A multi-user personal finance app using Express, MySQL 8, and a vanilla HTML/CSS/JavaScript frontend. In addition to user-scoped expense tracking and premium reports, it includes FinBot, a Groq-powered finance assistant that analyzes only the signed-in user's structured expense summary, and SMTP email for account and report workflows. No paid AI, cloud storage, or cloud database is required.

## Requirements and local setup

- Node.js 18 or newer
- MySQL 8 or Docker Desktop with Docker Compose

1. Create a database if it does not already exist:

   ```sql
   CREATE DATABASE expense_tracker;
   ```

2. Install packages and create your local environment file:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

3. Configure `.env` (see the environment variable table below). `JWT_SECRET`, Razorpay Test Mode credentials, and database connection settings are required. SMTP and Groq credentials are optional; without SMTP, email delivery is unavailable but the app still starts. FinBot returns a friendly unavailable message until `GROQ_API_KEY` is configured. The server refuses to start without a JWT secret and Razorpay test credentials, and refuses Razorpay keys that do not start with `rzp_test_`.
4. Run pending migrations and start the app:

   ```powershell
   npm run migrate
   npm start
   ```

   Migrations also run automatically during startup.
5. Open <http://localhost:3000>. Signup is at `/signup.html`; login is at `/login.html`.

The MySQL connection pool is created in `db.js` and shared by queries. Configure MySQL with least-privilege credentials for production. Do not commit `.env`; it is git-ignored.

## Screenshots

These screenshots use fictional demo expenses and an illustrative account.

### Premium dashboard

<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/3beba347-a15d-4f65-a8de-9cdb9e99c42d" />

### Chat Bot
<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/ccf7a787-07bb-450f-9442-9643a547ffba" />


### Sign in and create account

| Sign in | Create account |
| --- | --- |
| ![SpendWise sign-in page](screenshots/login.png) | ![SpendWise signup page](screenshots/signup.png) |

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | HTTP port; defaults to `3000` |
| `NODE_ENV` | No | `development` or `production` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Yes | MySQL connection pool |
| `MYSQL_ROOT_PASSWORD` | Docker only | Local MySQL root password used by Compose |
| `JWT_SECRET` | Yes | Private signing key for login tokens |
| `JWT_EXPIRES_IN` | No | JWT lifetime; defaults to `1d` |
| `CORS_ORIGIN` | No | Comma-separated frontend origin allowlist |
| `RAZORPAY_KEY_ID` | Yes | Razorpay Test Mode key ID; must start with `rzp_test_` |
| `RAZORPAY_KEY_SECRET` | Yes | Private Razorpay Test Mode secret; never sent to the browser |
| `PREMIUM_PRICE_PAISE` | No | Server-controlled price in paise; defaults to `49900` |
| `APP_BASE_URL` | No | Public base URL used in reset emails; defaults to localhost |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | No | SMTP transport settings; configure all four together |
| `SMTP_SECURE` | No | Set exactly `true` for implicit TLS; SMTP connections require TLS |
| `EMAIL_FROM` | No | Sender display name and address |
| `GROQ_API_KEY` | No | Server-only key for FinBot; never expose it to the browser |
| `GROQ_MODEL` | No | Groq model; defaults to `openai/gpt-oss-20b` |
| `GROQ_TIMEOUT_MS` | No | AI request timeout in milliseconds; defaults to `20000` |

When SMTP is configured, startup verifies the transport and logs a warning if verification fails without preventing the app from starting. Email messages are not sent when SMTP is unavailable. Set `APP_BASE_URL` to the externally reachable app URL when using password reset links. Keep all SMTP and AI credentials only in `.env`.

## Features

- Signup, bcrypt password hashes, JWT login, protected profile and user-owned expense APIs.
- Expense totals stored as MySQL `DECIMAL`, updated in database transactions.
- Premium Test Mode purchase verification with server-side HMAC validation.
- Premium leaderboard backed by indexed `users.totalExpense`, plus local spending insights.
- Rule-based category suggestions run locally; no AI API is called.
- FinBot chat with authenticated, user-scoped spending analysis; structured expense summaries are sent to Groq, never arbitrary SQL or another user's records.
- FinBot responses are formatted as concise plain text, with Markdown cleanup and safe browser rendering.
- SMTP email for welcome messages, password reset links, password-change notices, and premium report CSVs.
- Password reset uses a random, single-use token whose hash is stored for 15 minutes; requests return the same message whether an account exists or not.
- Daily/monthly/yearly/custom reports, formula-safe CSV downloads, email delivery to the account's own address, and per-user download history stored under ignored `/reports`.
- User-scoped pagination with page sizes 5, 10, 25, or 50.
- Helmet, CORS allowlist, auth rate limits, compression, request/file logging, health check, and graceful shutdown.

## API

All responses are JSON except the authenticated CSV file response and the reset-link redirect. Expense and premium routes return `401` when the bearer token is missing/invalid. Expense IDs and report download IDs belonging to another user are not revealed.

| Method | Endpoint | Auth required | Premium only | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | No | No | Check database availability |
| `POST` | `/api/auth/signup` | No | No | Create an account |
| `POST` | `/api/auth/login` | No | No | Verify credentials and return JWT |
| `GET` | `/api/auth/me` | Yes | No | Return the current public profile |
| `GET` | `/api/expenses?page=1&limit=10` | Yes | No | List the user's paginated expenses and page metadata |
| `POST` | `/api/expenses` | Yes | No | Create an expense for the current user |
| `PUT` | `/api/expenses/:id` | Yes | No | Update an owned expense |
| `DELETE` | `/api/expenses/:id` | Yes | No | Delete an owned expense |
| `POST` | `/api/expenses/suggest-category` | Yes | No | Suggest a local rule-based category |
| `POST` | `/api/chat` | Yes | No | Ask FinBot about the authenticated user's expense data |
| `POST` | `/api/purchase/create-order` | Yes | No | Create a server-priced Razorpay Test Mode order |
| `POST` | `/api/purchase/verify` | Yes | No | Verify payment signature and activate premium |
| `POST` | `/api/purchase/failed` | Yes | No | Mark an owned pending order failed |
| `GET` | `/api/premium/leaderboard` | Yes | Yes | Return up to 20 public leaderboard rows |
| `GET` | `/api/premium/insights` | Yes | Yes | Return local spending insights and saving tips |
| `GET` | `/api/premium/reports?type=daily\|monthly\|yearly\|range...` | Yes | Yes | View a user-scoped report |
| `POST` | `/api/premium/reports/email` | Yes | Yes | Email a report CSV to the account's own address (3 per hour) |
| `POST` | `/api/premium/reports/download` | Yes | Yes | Generate and record a CSV |
| `GET` | `/api/premium/reports/downloads` | Yes | Yes | List the current user's downloads |
| `GET` | `/api/premium/reports/download/:id` | Yes | Yes | Download an owned CSV |
| `POST` | `/api/password/forgot` | No | No | Request a reset link; response does not reveal account existence |
| `GET` | `/api/password/reset/:id` | No | No | Validate an active reset link and redirect to the reset form |
| `POST` | `/api/password/reset/:id` | No | No | Set a new password and deactivate the one-time link |

Send authenticated API requests with `Authorization: Bearer <token>`. Signup and expense bodies:

```json
{
  "name": "Rishi",
  "email": "rishi@example.com",
  "password": "a-secure-password",
  "confirmPassword": "a-secure-password"
}
```

```json
{
  "amount": 12.5,
  "description": "Lunch",
  "category": "Food"
}
```

Expense amount must be positive with at most two decimal places. Categories are Food, Travel, Rent, Shopping, Salary, and Other. The category endpoint accepts `{ "description": "..." }`. Reports accept `type=daily&date=YYYY-MM-DD`, `type=monthly&date=YYYY-MM`, `type=yearly&date=YYYY`, or `type=range&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`. CSV download accepts the same filter fields in its JSON body.

FinBot accepts `{ "message": "Where should I spend less?", "history": [] }` at `POST /api/chat`; it requires authentication and limits requests. The backend calculates a structured summary from the caller's expenses before asking Groq for a response. Premium report email accepts the same report filters as the report and CSV endpoints in its JSON body; it always sends to the account email and ignores any recipient supplied by the client.

Pagination responds with `expenses`, `currentPage`, `hasNextPage`, `hasPreviousPage`, `nextPage`, `previousPage`, `lastPage`, and `total`. `limit` must be 5, 10, 25, or 50; the frontend remembers the selection in localStorage.

## Password and data security

Plain-text passwords expose every account if a database or backup is accessed. Reversible encryption has the same core weakness because someone who obtains the key can recover the original passwords. The application stores bcrypt salted, deliberately slow one-way hashes (12 rounds); it never returns or logs passwords or password hashes.

JWT, Razorpay, SMTP, and Groq secrets are kept server-side as configuration. The browser receives a Razorpay Test Mode key ID only. Password reset tokens are random, single-use, expire after 15 minutes, and are stored as hashes; token paths are redacted from request logs. Premium authorization is checked against the database rather than relying on a JWT claim. User expense queries and report downloads are scoped to the authenticated user.

## Database schema and migrations

Numbered SQL files live in `migrations/`; the migration runner records applied filenames in `schema_migrations`, runs unapplied scripts in order, and uses idempotent DDL. It runs on startup and through `npm run migrate`. `npm run migrate:down` applies the matching down script for the most recently applied version; down scripts can drop tables/columns and permanently remove data, so use them only after a backup and explicit review.

The current migrations create/upgrade:

- `users`: account data, bcrypt hash, premium flag, denormalized `totalExpense`, and its leaderboard index.
- `Expense.userId`: nullable user foreign key with `ON DELETE CASCADE` and an index.
- `orders`: Razorpay order/payment status and user foreign key.
- `forgot_password_requests`: hashed reset token, expiry, active flag, and user foreign key.
- `files_downloaded`: report download history and user foreign key.

Legacy expense rows are preserved when `Expense.userId` is added. They remain `NULL`, are never returned by a user's expense query, and startup warns how many such orphan rows exist. Do not backfill an expense to a user unless its owner is known.

To safely add a column to a populated table:

1. Add a new, next-numbered `*.up.sql` migration. Prefer a nullable or safely defaulted column first; do not make an unbackfilled column `NOT NULL`.
2. Deploy the nullable column, backfill in bounded batches using verified source data, and check row counts.
3. Add constraints or indexes in a later migration after the backfill is verified. Keep each DDL operation guarded/idempotent because MySQL DDL may commit independently.
4. Test on a database copy and keep a backup before production migration. Never drop or rewrite populated data as part of a schema upgrade.

## Transactions

A transaction groups database changes so they all commit together or all roll back together. The app uses a checked-out MySQL connection with `beginTransaction`, `commit`, `rollback`, and `release` for:

- Expense create/update/delete together with `users.totalExpense`.
- Payment verification's order status and `users.isPremium`.
- Password reset's password hash and one-time request deactivation.

The leaderboard uses the indexed, denormalized `users.totalExpense` column rather than aggregating the `Expense` table for every request. Expense writes maintain that value in the same transaction, so leaderboard queries can read a compact indexed order directly.

## Local Docker Compose

Copy `.env.example` to `.env`, set a strong `JWT_SECRET` and free Razorpay Test Mode credentials, then run:

```powershell
docker compose up --build
```

Open <http://localhost:3000>. Compose starts MySQL 8 and the app, waits for MySQL health, and persists the database, `/reports`, and `/logs` in local Docker volumes. No cloud storage is configured. SMTP and Groq features require outbound network access when used; neither is needed for the app to start.

## Tests and operational checks

Run the mock-backed suite:

```powershell
npm test
```

Tests use fake MySQL connections and mocked Razorpay/Nodemailer operations; they do not call a live payment gateway or send mail. `GET /health` runs `SELECT 1` and returns `503` if MySQL is unavailable. In production, set `NODE_ENV=production`, configure HTTPS at the reverse proxy, set a restrictive `CORS_ORIGIN`, and use private credentials. Request logging excludes bodies and headers; production errors do not return stack traces.

Free deployment notes only: self-hosting on your own computer or hardware avoids a hosting bill. Free cloud tiers change often and may impose card or usage requirements; verify provider billing terms yourself before using any third-party host. This repository configures Docker for local use only.

## Manual test checklist

1. **Signup/login and security:** create an account, log in, inspect `expenseTrackerToken` in localStorage, call `/api/auth/me` with and without the bearer token, and confirm the no-token request returns `401`.
2. **User isolation and pagination:** create two users and distinct expenses. Verify neither sees the other's data; test page 1/2, page sizes 5/10/25/50, invalid limits, and deleting the only row on the last page.
3. **Totals and rollback:** add, edit, and delete expenses with fractional cents and verify `users.totalExpense`. In tests, injected failures after the first write roll back both expense+total and order+premium changes.
4. **Category suggestions:** type descriptions containing `pizza`, `bus`, `wifi`, `shirt`, and `bonus`; verify suggestions and manually change a suggestion before saving.
5. **Premium:** complete a Razorpay Test Mode payment, verify `orders.status` and `users.isPremium`, refresh to retain the premium badge, and confirm a second non-premium user receives `403` for leaderboard, insights, and reports. Do not use live keys.
6. **Forgot/reset:** request a reset for a known and unknown email and confirm the same generic response. Open the reset link delivered to the test inbox, reset the password, then try the same link again and confirm it is rejected. Test an expired link and confirm a changed-password notice is sent.
7. **Reports:** select daily/monthly/yearly/custom ranges, check category and income/expense totals, email the report to the account address, download a CSV, try a description beginning with `=`, `+`, `-`, or `@`, and re-download it from history. Confirm another user cannot access the report and report email is rate limited.
8. **FinBot:** ask a natural-language question about actual expenses and verify the answer is concise, uses plain text, and does not infer category contents. Confirm unauthenticated requests are rejected and provider outages display a friendly error.
9. **Migrations:** run `npm run migrate` twice on a fresh database and confirm the second run is a no-op. On a copy of an existing database, confirm old expense rows remain and orphan rows stay inaccessible.
10. **Docker and health:** run `docker compose up --build`, open the app, then request `/health`; stop MySQL and verify health returns `503`.
