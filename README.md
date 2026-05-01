# CertVault — Full-Stack Certificate Verification System

A complete certificate issuance and verification system with a Node.js backend
and a JSON file database. Zero external dependencies — runs with plain Node.js.

---

## Quick Start

### 1. Make sure Node.js is installed
```
node --version   # needs v14 or higher
```

### 2. Start the server
```
node server.js
```

### 3. Open in browser
```
http://localhost:3000
```

That's it. No npm install needed.

---

## Features

### Backend (server.js)
- Pure Node.js — uses only built-in modules: `http`, `fs`, `path`, `crypto`, `url`
- REST API with full CRUD
- JSON file database (`db.json`) with atomic writes
- Auto-seeds 5 demo certificates on first run
- Request logging to console

### REST API Endpoints

| Method | Endpoint                          | Description                  |
|--------|-----------------------------------|------------------------------|
| GET    | /api/stats                        | Dashboard statistics         |
| GET    | /api/certificates                 | List all (filterable)        |
| GET    | /api/certificates/:id             | Get single certificate       |
| POST   | /api/certificates                 | Issue new certificate        |
| PUT    | /api/certificates/:id/revoke      | Revoke a certificate         |
| DELETE | /api/certificates/:id             | Delete a certificate         |
| GET    | /api/verify?id=&email=&name=      | Verify by ID, email, or name |
| GET    | /api/activity                     | Activity log                 |
| GET    | /api/export                       | Download all as CSV          |

### Frontend (public/)
- Dashboard with live stats + activity log
- Issue Certificate form with live preview
- Verify Certificate (search by ID, email, or name)
- Records table with search, filter, export CSV
- Revoke Certificate with live certificate lookup

---

## File Structure

```
certvault/
├── server.js          ← Node.js backend (zero dependencies)
├── db.json            ← Auto-created database on first run
├── README.md
└── public/
    ├── index.html
    ├── css/
    │   └── style.css
    └── js/
        └── app.js
```

---

## Change the Port

```
PORT=8080 node server.js
```

Or edit line 13 in server.js:
```js
const PORT = process.env.PORT || 3000;
```

---

## Demo Data

On first run, 5 sample certificates are seeded automatically:
- Alice Johnson — Active (Full Stack Web Dev)
- Bob Martinez — Active (Machine Learning)
- Carol White — Expired (UX/UI Design)
- David Lee — Revoked (Ethical Hacking)
- Eva Chen — Active (AWS Solutions Architect)

Try verifying with: `CERT-2024-DEMO0001`
