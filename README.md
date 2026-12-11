# AURA Vake Residence

A Georgian-language real estate website and lightweight sales dashboard for a fictional residential development in Tbilisi. The project demonstrates a responsive marketing site, apartment search, saved comparisons, mortgage estimates, visit bookings, lead capture, and a small Node.js API.

> **Demo project:** apartment details and generated illustrations are sample content. The site is not connected to a real property developer or a production booking system.

## Preview

The landing page uses original, locally generated artwork, so the main experience works without third-party image services:

![Illustrated AURA Residence exterior](assets/aura-hero.png)

## Features

- Responsive Georgian-language landing page with project information and image gallery
- Apartment catalog with room, availability, view, budget, and sorting filters
- Compare up to four apartments in the browser
- Mortgage payment estimate with adjustable deposit, term, and interest rate
- Lead form and visit booking form with server-side validation
- Sales dashboard for reviewing requests and updating their status
- JSON file storage with a separate, version-controlled sample inventory
- No third-party runtime dependencies

## Requirements

- Node.js 20 or later
- npm

## Run locally

```bash
npm start
```

Then open:

- Website: <http://localhost:3000>
- Sales dashboard: <http://localhost:3000/admin.html>
- Health endpoint: <http://localhost:3000/api/health>

The local demo admin token is `demo-admin`. Enter it in the dashboard. To use a different token, set `AURA_ADMIN_TOKEN` before starting the server.

PowerShell:

```powershell
$env:AURA_ADMIN_TOKEN = "replace-with-a-long-random-token"
npm start
```

Bash or macOS/Linux:

```bash
AURA_ADMIN_TOKEN="replace-with-a-long-random-token" npm start
```

Set `PORT` to change the default port. In production mode (`NODE_ENV=production`), the server requires a custom `AURA_ADMIN_TOKEN` of at least 32 characters. The built-in demo token is for local evaluation only.

## API overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service and inventory summary |
| `GET` | `/api/stats` | Public summary statistics |
| `GET` | `/api/units` | Inventory; supports `rooms`, `status`, `view`, `maxPrice`, and `sort` filters |
| `GET` | `/api/units/:id` | Apartment details |
| `POST` | `/api/leads` | Submit a contact request |
| `POST` | `/api/bookings` | Request a visit time |
| `GET` | `/api/admin/summary` | Dashboard summary (admin token required) |
| `GET` | `/api/admin/leads` | List contact requests (admin token required) |
| `GET` | `/api/admin/bookings` | List visit requests (admin token required) |
| `PATCH` | `/api/admin/leads/:id` | Update lead status (admin token required) |
| `PATCH` | `/api/admin/bookings/:id` | Update booking status (admin token required) |

Send the admin token in an `Authorization: Bearer <token>` header.

## Data and project structure

```text
.
├── admin.html          # Sales dashboard
├── app.js              # Public site interactions
├── assets/             # Locally generated artwork
├── data/
│   └── units.json      # Sample apartment inventory
├── index.html          # Public landing page and styles
├── server.js           # HTTP server and JSON API
└── tools/
    └── generate-assets.ps1
```

On first start, the server creates `data/db.json` from `data/units.json`. Lead, booking, and audit records are written to that runtime database. It is intentionally ignored by Git to keep submitted contact details out of source control; deleting it resets the demo to the sample inventory.

## Checks

```bash
npm run check
```

The check script validates the JavaScript syntax. The app uses only Node.js built-ins and browser APIs, so there is no dependency installation step.

## Notes

The JSON store is suitable for a local portfolio demo. The optional artwork generator uses Windows PowerShell and `System.Drawing`. A deployed, multi-user service would need persistent database storage, deployment-specific secrets, and operational safeguards before handling real customer data.
