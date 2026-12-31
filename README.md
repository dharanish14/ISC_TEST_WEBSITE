# Northstar Employee Identity Dashboard

React + Vite dashboard, Express REST API, and Neon PostgreSQL. The interface includes a light theme, switchable dark theme, animated navigation/cards, a dedicated Analytics page, and separate Employees and Entitlements pages.

## Architecture
React/Vite frontend -> Express REST API -> Neon PostgreSQL. The browser never connects directly to Neon. Employee and entitlement data persist in PostgreSQL rather than a Render local JSON file.

## Local setup
1. Install Node.js 20+.
2. Copy `.env.example` to `server/.env` and set `DATABASE_URL` to the Neon connection string for the intended branch.
3. Run `npm install && npm run install:all && npm run dev`.
4. Open http://localhost:5173. API: http://localhost:4000/api/health

## Render deployment
Build command: `npm install && npm run install:all && npm run build`
Start command: `npm start`
Set these environment variables on the Render Web Service:
- `DATABASE_URL`: Neon connection string for the chosen branch (keep secret).
- `NODE_ENV=production`
- Optional `CORS_ORIGIN`: comma-separated allowed frontend origins. Leave unset for same-origin deployment.

After setting variables, redeploy the service. Verify `/api/health` reports `database: Neon PostgreSQL`.

## API
- GET `/api/health`
- GET `/api/stats`
- GET `/api/employees` (search, department, status, page, limit)
- GET `/api/employees/:id`
- POST `/api/employees`
- PUT/PATCH `/api/employees/:id`
- DELETE `/api/employees/:id`
- GET `/api/entitlements`

## Security
This project still needs authentication, authorization, audit logging, and rate limiting before it is used with real employee data. The current API allows public read/write access if deployed without an access-control layer. Use fictional demo data only until those controls are implemented. Never commit `.env`, passwords, or connection strings.
