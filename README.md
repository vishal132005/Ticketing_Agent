# MUSE — AI-Powered Museum Discovery Platform

> SIH 2026 | Problem Statement #1648

## Quick Start

### 1. Configure Environment Variables

**Backend** — copy and fill in:
```bash
cp backend/.env.example backend/.env
```

Required keys in `backend/.env`:
| Variable | Where to get it |
|----------|----------------|
| `SUPABASE_URL` | Supabase Dashboard → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Settings → API (service_role) |
| `GOOGLE_MAPS_API_KEY` | Google Cloud Console → APIs & Services → Credentials |
| `GOOGLE_GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com) → Get API Key |

Enable these Google APIs in Cloud Console:
- Places API (New)
- Geocoding API
- Routes API

**Frontend** — copy and fill in:
```bash
cp frontend/.env.example frontend/.env
```

Required keys in `frontend/.env`:
| Variable | Where to get it |
|----------|----------------|
| `VITE_SUPABASE_URL` | Same as SUPABASE_URL above |
| `VITE_SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API (anon public) |

### 2. Set Up Supabase Database

Run the schema in your Supabase SQL Editor:
```
backend/src/db/schema.sql
```
(Dashboard → SQL Editor → paste the entire file → Run)

### 3. Start Services

**Terminal 1 — Backend:**
```bash
cd backend
npm install
npm run dev
# → http://localhost:3000
# → Test: http://localhost:3000/api/health
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

## Architecture

```
React Frontend (port 5173)
    ↓ /api/* proxied to :3000
Node.js + Express Backend (port 3000)
    ├── Supabase (auth + database)
    ├── Google Places API (real museum data)
    ├── Google Geocoding API (location search)
    ├── Google Routes API (travel times)
    └── Gemini AI (multilingual agent + tool calling)
```

## Features

- 📍 **Nearby Museums** — real museums from GPS location
- ✈️ **Destination Search** — plan a trip to any city
- 🤖 **AI Chat** — multilingual (English, Hindi, Marathi, French)
- 🗺️ **Trip Planner** — real itineraries with real museums and routes
- 🎫 **Ticket Booking** — booking flow with QR tickets
- 💳 **Payment** — Razorpay integration (test mode)

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/museums/nearby` | Nearby museums by coordinates |
| GET | `/api/museums/search` | Search museums by query |
| GET | `/api/museums/:id` | Museum details |
| GET | `/api/location/search` | Geocode a place name |
| GET | `/api/location/reverse` | Reverse geocode coordinates |
| POST | `/api/routes/calculate` | Calculate travel route |
| POST | `/api/trips/analyze` | Analyze trip from natural language |
| POST | `/api/trips` | Create a trip |
| POST | `/api/trips/itinerary` | Generate itinerary |
| GET | `/api/trips` | List user trips |
| POST | `/api/chat/sessions` | Create chat session |
| POST | `/api/chat/message` | Send message to MUSE AI |
| GET | `/api/chat/sessions/:id` | Get session with messages |
| GET | `/api/bookings` | User's bookings |
| GET | `/api/bookings/:id` | Booking details |
