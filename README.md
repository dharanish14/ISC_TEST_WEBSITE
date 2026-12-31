# Northstar Employee Identity Dashboard

React + Vite dashboard, Express REST API, and a JSON-file database. The redesigned interface includes a clean light theme, a switchable dark theme, animated navigation and cards, a dedicated Analytics page, and separate Employees and Entitlements pages.

## Run locally
1. Install Node.js 20+.
2. Open a terminal in this folder.
3. Run:
   ```bash
   npm install
   npm run install:all
   npm run dev
   ```
4. Open http://localhost:5173. API: http://localhost:4000/api/employees

## Data
Employee and entitlement data live in `server/data/db.json`. The API writes updates to this file using an atomic replacement. Each employee has a unique numeric ID. Deleting `/api/employees/:id` removes only that matching record, not the whole collection.

## API
- GET `/api/health`
- GET `/api/stats`
- GET `/api/employees` (search, department, status, page, limit query parameters)
- GET `/api/employees/:id`
- POST `/api/employees`
- PUT/PATCH `/api/employees/:id`
- DELETE `/api/employees/:id`
- GET `/api/entitlements`

## Render later
Create one Render Web Service from this repository.
Build command:
`npm install && npm run install:all && npm run build`
Start command:
`npm start`
Set `NODE_ENV=production`.

IMPORTANT: Render free web services have an ephemeral filesystem. Changes written to `server/data/db.json` can be lost on restart/redeploy. For persistence on Render, attach a persistent disk (paid) and set `DATA_FILE=/var/data/db.json`. Keep a backup of your JSON file.

## Security
As requested, no authentication is included. Anyone who can reach a public deployment can read, add, edit and delete records. Use fictional demo data only until authentication and authorization are added. This is not safe for real employee information.
