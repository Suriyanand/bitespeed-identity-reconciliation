# BiteSpeed Identity Reconciliation Service

A backend service to identify and consolidate customer identities across multiple purchases.

## 🚀 Live Endpoint

> **POST** `https://YOUR-APP.onrender.com/identify`

---

## 🧠 How It Works

The `/identify` endpoint reconciles customer identities by:

1. **Finding** all existing contacts matching the incoming email or phone
2. **Merging** separate clusters if the request links two previously unconnected primaries (older one wins)
3. **Creating** a new secondary contact if the request contains new information tied to an existing contact
4. **Creating** a brand new primary contact if no match exists

### Key Rules
- The **oldest** contact in a cluster is always `primary`
- All others are `secondary` and point to the primary via `linkedId`
- If two separate primaries get linked, the **newer one is demoted** to secondary

---

## 📦 Setup

### Prerequisites
- Node.js 18+
- PostgreSQL database

### Local Development

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_USERNAME/bitespeed-identity-reconciliation
cd bitespeed-identity-reconciliation

# 2. Install dependencies
npm install

# 3. Set environment variables
cp .env.example .env
# Edit .env with your DATABASE_URL

# 4. Run in dev mode
npm run dev
```

### Environment Variables

```env
DATABASE_URL=postgresql://username:password@localhost:5432/bitespeed
PORT=3000
```

---

## 🌐 Deployment on Render (Free)

1. Push code to GitHub
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect your GitHub repo
4. Set:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
5. Add environment variable: `DATABASE_URL` (from Render PostgreSQL or Supabase)
6. Deploy!

---

## 📡 API Reference

### `POST /identify`

**Request Body (JSON):**
```json
{
  "email": "mcfly@hillvalley.edu",
  "phoneNumber": "123456"
}
```
> At least one of `email` or `phoneNumber` is required. Both can be null individually.

**Response:**
```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu", "mcfly@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": [23]
  }
}
```

---

## 🧪 Test Cases

### New contact (no match):
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "new@example.com", "phoneNumber": "9999"}'
```

### Secondary creation (new info on known contact):
```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "new@example.com", "phoneNumber": "8888"}'
```

### Primary merger (two separate clusters linked):
```bash
# First create two separate primaries, then link them
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "george@hillvalley.edu", "phoneNumber": "717171"}'
```

---

## 🗄️ Database Schema

```sql
CREATE TABLE "Contact" (
  id              SERIAL PRIMARY KEY,
  "phoneNumber"   VARCHAR(20),
  email           VARCHAR(255),
  "linkedId"      INTEGER REFERENCES "Contact"(id),
  "linkPrecedence" VARCHAR(10) CHECK ("linkPrecedence" IN ('primary', 'secondary')),
  "createdAt"     TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt"     TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "deletedAt"     TIMESTAMP WITH TIME ZONE
);
```

---

## 🛠 Tech Stack

- **Runtime:** Node.js + TypeScript
- **Framework:** Express.js
- **Database:** PostgreSQL
- **Hosting:** Render.com
