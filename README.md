<div align="center">

# 💸 SpendWise: Expense Tracker

**A multi-user personal finance app with an AI assistant, premium reports and email workflows.**

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-000000?logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)
![JavaScript](https://img.shields.io/badge/Frontend-Vanilla%20JS-F7DF1E?logo=javascript&logoColor=black)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

[Features](#-features) · [Screenshots](#-screenshots) · [Quick start](#-quick-start) · [Configuration](#-configuration) · [API](#-api) · [Security](#-security)

</div>

---

## ✨ Features

| Area | What you get |
| --- | --- |
| 🔐 **Accounts** | Signup, JWT login, bcrypt hashing, protected profile |
| 💰 **Expenses** | User-scoped CRUD, pagination (5, 10, 25, 50), rule-based category suggestions |
| 🤖 **FinBot** | Groq-powered answers about your own spending, in clean readable points |
| 📧 **Email** | Welcome, password reset, password changed and report emails |
| ⭐ **Premium** | Razorpay Test Mode upgrade, leaderboard, insights, reports, CSV export |
| 🛡️ **Operations** | Helmet, CORS allowlist, rate limits, compression, logging, health check, graceful shutdown |

No paid AI, cloud storage or cloud database is required.

### 🤖 FinBot

- Uses `openai/gpt-oss-20b` through Groq by default, with low reasoning effort.
- The backend builds a structured summary of **only the signed-in user's** expenses. No arbitrary SQL or other users' records are sent.
- Replies are short plain text. Leftover Markdown is cleaned up, and the browser renders it with safe DOM elements and highlighted ₹ amounts.
- Includes suggested prompts, typing indicator, clear chat and session-only history.
- Rate limited, with request timeout and a friendly fallback. Provider errors are logged server-side with API keys redacted.
- FinBot never creates or changes expenses. Treat its suggestions as guidance, not financial advice.

### 📧 Email

- Sent with Nodemailer over SMTP, with HTML and plain-text versions. User content is HTML-escaped.
- A failed email never blocks registration or a password change.
- Reset links are random, single-use, stored only as hashes and expire after 15 minutes.
- Report emails are premium-only, limited to 3 per hour and sent only to the account's own address.

## 📸 Screenshots

These screenshots use fictional demo expenses and an illustrative account.

### Premium dashboard
<img width="100%" alt="SpendWise premium dashboard" src="https://github.com/user-attachments/assets/3beba347-a15d-4f65-a8de-9cdb9e99c42d" />

### FinBot
<img width="100%" alt="FinBot chat assistant" src="https://github.com/user-attachments/assets/ccf7a787-07bb-450f-9442-9643a547ffba" />

### Sign in and create account

| Sign in | Create account |
| --- | --- |
| ![SpendWise sign-in page](screenshots/login.png) | ![SpendWise signup page](screenshots/signup.png) |

## 🏗️ Architecture

```mermaid
flowchart LR
    UI[HTML / CSS / JS] -->|REST + JWT| API[Express API]
    API --> DB[(MySQL 8)]
    API --> AI[Groq]
    API --> SMTP[SMTP server]
    API --> PAY[Razorpay Test Mode]
```

## 🚀 Quick start

**Requirements:** Node.js 18+ and MySQL 8, or Docker Desktop with Compose.

```sql
CREATE DATABASE expense_tracker;
```

```powershell
npm install
Copy-Item .env.example .env   # then fill in your values
npm run migrate
npm start
```

Open <http://localhost:3000> (signup: `/signup.html`, login: `/login.html`). Migrations also run automatically at startup.

### 🐳 Docker Compose

Set `MYSQL_ROOT_PASSWORD`, a strong `JWT_SECRET` and Razorpay Test Mode credentials in `.env`, then run:

```powershell
docker compose up --build
```

The database, `/reports` and `/logs` persist in local volumes. This setup is for local use.

## ⚙️ Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | HTTP port, default `3000` |
| `NODE_ENV` | No | `development` or `production` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Yes | MySQL connection |
| `MYSQL_ROOT_PASSWORD` | Docker only | MySQL root password for Compose |
| `JWT_SECRET` | Yes | Signing key for login tokens |
| `JWT_EXPIRES_IN` | No | Token lifetime, default `1d` |
| `CORS_ORIGIN` | No | Comma-separated origin allowlist |
| `RAZORPAY_KEY_ID` | Yes | Test key ID, must start with `rzp_test_` |
| `RAZORPAY_KEY_SECRET` | Yes | Test secret, server only |
| `PREMIUM_PRICE_PAISE` | No | Server-controlled price, default `49900` |
| `APP_BASE_URL` | No | Base URL for reset links, default localhost |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | No | SMTP settings, set all four together |
| `SMTP_SECURE` | No | `true` only for implicit TLS. TLS is always required |
| `EMAIL_FROM` | No | Sender name and address |
| `GROQ_API_KEY` | No | Server-only key for FinBot |
| `GROQ_MODEL` | No | Default `openai/gpt-oss-20b` |
| `GROQ_TIMEOUT_MS` | No | AI timeout, default `20000` |

The server will not start without a JWT secret and Razorpay test credentials. Without SMTP or Groq the app still runs, but email or FinBot is unavailable.

### Gmail SMTP setup

1. Turn on 2-Step Verification in your Google Account.
2. Create an App Password.
3. Add it to `.env`:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=you@example.com
SMTP_PASS=your-app-password
EMAIL_FROM=you@example.com
```

> ⚠️ Never commit `.env`. It is git-ignored.

## 🔌 API

Send authenticated requests with `Authorization: Bearer <token>`.

<details>
<summary><b>View all endpoints</b></summary>

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | Database health |
| POST | `/api/auth/signup` | Public | Create account |
| POST | `/api/auth/login` | Public | Log in |
| GET | `/api/auth/me` | User | Current profile |
| GET | `/api/expenses?page=1&limit=10` | User | List expenses |
| POST | `/api/expenses` | User | Add expense |
| PUT | `/api/expenses/:id` | User | Update own expense |
| DELETE | `/api/expenses/:id` | User | Delete own expense |
| POST | `/api/expenses/suggest-category` | User | Suggest category |
| POST | `/api/chat` | User | Ask FinBot |
| POST | `/api/purchase/create-order` | User | Create test order |
| POST | `/api/purchase/verify` | User | Verify and activate premium |
| POST | `/api/purchase/failed` | User | Mark order failed |
| GET | `/api/premium/leaderboard` | Premium | Top 20 |
| GET | `/api/premium/insights` | Premium | Spending insights |
| GET | `/api/premium/reports` | Premium | View report |
| POST | `/api/premium/reports/email` | Premium | Email report CSV |
| POST | `/api/premium/reports/download` | Premium | Generate CSV |
| GET | `/api/premium/reports/downloads` | Premium | Download history |
| GET | `/api/premium/reports/download/:id` | Premium | Download own CSV |
| POST | `/api/password/forgot` | Public | Request reset link |
| GET | `/api/password/reset/:id` | Public | Validate reset link |
| POST | `/api/password/reset/:id` | Public | Set new password |

</details>

<details>
<summary><b>View request examples and rules</b></summary>

```json
{ "name": "Demo User", "email": "demo@example.com", "password": "a-secure-password", "confirmPassword": "a-secure-password" }
```

```json
{ "amount": 12.5, "description": "Lunch", "category": "Food" }
```

```json
{ "message": "Where should I spend less?", "history": [] }
```

- Amounts are positive with at most two decimals.
- Categories: Food, Travel, Rent, Shopping, Salary, Other.
- Report filters: `type=daily&date=YYYY-MM-DD`, `type=monthly&date=YYYY-MM`, `type=yearly&date=YYYY`, or `type=range&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`. CSV download and report email take the same fields as JSON.
- Pagination returns `expenses`, `currentPage`, `hasNextPage`, `hasPreviousPage`, `nextPage`, `previousPage`, `lastPage` and `total`.

</details>

## 🔒 Security

- Passwords are stored as salted bcrypt hashes (12 rounds) and never returned or logged.
- JWT, Razorpay, SMTP and Groq secrets stay on the server. The browser only receives the Razorpay test key ID.
- Forgot-password responses don't reveal whether an account exists, and reset tokens are redacted from request logs.
- Premium access is checked against the database, not a JWT claim.
- Expense queries and report downloads are scoped to the authenticated user.
- CSV exports are protected against formula injection.

## 🗄️ Database and transactions

<details>
<summary><b>Schema and migrations</b></summary>

Numbered SQL files in `migrations/` are tracked in `schema_migrations`. They create `users`, `Expense.userId`, `orders`, `forgot_password_requests` and `files_downloaded`.

`npm run migrate:down` reverts the latest migration. It can permanently delete data, so back up first.

Legacy expenses keep `userId = NULL`, stay hidden from users and trigger a startup warning.

To add a column safely: add a new numbered migration with a nullable column, backfill verified data in batches, then add constraints in a later migration. Test on a database copy first.

</details>

<details>
<summary><b>Transactions</b></summary>

Commit and rollback protect expense changes with `users.totalExpense`, payment status with premium activation, and password updates with reset-link deactivation. The leaderboard reads the indexed `totalExpense` column.

</details>

## 🧪 Testing

```powershell
npm test
```

Tests use fake database connections and mocked Razorpay and Nodemailer, so no payments are made and no mail is sent. `GET /health` returns `503` if MySQL is unavailable.

<details>
<summary><b>Manual test checklist</b></summary>

- [ ] Sign up, log in, and confirm `/api/auth/me` returns `401` without a token.
- [ ] With two users, confirm neither sees the other's data.
- [ ] Test pagination sizes, invalid limits and deleting the last row on a page.
- [ ] Add, edit and delete decimal amounts and check the totals.
- [ ] Try category suggestions with `pizza`, `bus`, `wifi`, `shirt` and `bonus`.
- [ ] Complete a test payment and confirm non-premium users get `403`.
- [ ] Check the welcome, reset and password-changed emails. Confirm a reset link works only once and expires.
- [ ] Filter, download and email reports. Test a description starting with `=`.
- [ ] Ask FinBot about your expenses and check the figures.
- [ ] Run migrations twice, then stop MySQL and confirm `/health` returns `503`.

</details>

## 🌐 Production notes

Set `NODE_ENV=production`, use HTTPS at a reverse proxy, restrict `CORS_ORIGIN`, set `APP_BASE_URL` to your public URL and use least-privilege database credentials. Free cloud tiers change often, so check provider billing terms before deploying.
