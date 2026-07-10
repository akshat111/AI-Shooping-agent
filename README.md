<div align="center">

<h1>🛒 AI Shopping Agent</h1>

<p>
  <strong>Autonomous multi-agent AI system that researches, compares, and recommends the best products — so you don't have to.</strong>
</p>

<p>
  <img src="https://img.shields.io/badge/FastAPI-0.110+-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white" />
  <img src="https://img.shields.io/badge/LangGraph-Agent_Pipeline-FF6B35?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Groq-LLaMA_3.3_70B-8B5CF6?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Qdrant-Vector_DB-DC143C?style=for-the-badge&logo=qdrant&logoColor=white" />
  <img src="https://img.shields.io/badge/SQLite-PostgreSQL-003B57?style=for-the-badge&logo=postgresql&logoColor=white" />
</p>

<p>
  <a href="#-demo">Demo</a> •
  <a href="#-features">Features</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-getting-started">Getting Started</a> •
  <a href="#-api-reference">API</a> •
  <a href="#-roadmap">Roadmap</a>
</p>

</div>

---

## 🤔 Problem Statement

Buying anything in India today is painful:
- 5+ browser tabs open (Amazon, Flipkart, YouTube reviews, Reddit, GSMArena…)
- Hours of research just to find a product
- No personalized memory of your past preferences
- No real-time price alerts when prices drop

**AI Shopping Agent solves all of this in a single natural-language query.**

---

## ✨ Features

| Feature | Description |
|---|---|
| 🤖 **Multi-Agent Pipeline** | 6 specialized LangGraph agents working in parallel |
| 🔍 **Real-time Web Research** | Searches across the internet via Tavily API |
| ⭐ **Review Aggregation** | Scrapes and summarizes reviews with sentiment scores |
| 💰 **Price Comparison** | Checks Amazon, Flipkart & more for best deals |
| 🧠 **Personal Memory** | Qdrant vector DB remembers your preferences across searches |
| 👨‍👩‍👧 **Family Profiles** | Separate search profiles for each family member |
| 📋 **Wishlist + Price Alerts** | Monitor products, get notified when price drops to target |
| 📡 **Live Streaming UI** | Server-Sent Events show real-time agent progress |
| 🔐 **JWT Authentication** | Secure login with access + refresh token flow |
| 🗄️ **Persistent History** | Every search stored and re-runnable from sidebar |

---

## 🏗️ Architecture

```
User (Next.js Frontend)
        │
        ▼
API Gateway (FastAPI + JWT Auth)
        │
   ┌────┴──────────────────────────────────────┐
   │           LangGraph Orchestrator           │
   │                                            │
   │  Planner → Search → ┬─ Review Agent        │
   │                     ├─ Price Agent  ──┬─── │─→ Comparison → Decision
   │                     └─────────────────┘    │
   └────────────────────────────────────────────┘
        │
   ┌────┴──────────────────┐
   │  Data Layer            │
   │  SQLite / PostgreSQL   │  ← Auth, Profiles, Wishlist, History
   │  Qdrant (URL-based)    │  ← User Memory Vectors (local or cloud)
   │  Redis                 │  ← Job Queue & Cache (required)
   └───────────────────────┘
        │
   Background Workers
   └── Celery Beat → Price Monitor (every 6h prod / 5min dev) → Notifications
```

### 🤖 The 6-Agent Pipeline

| Agent | Role | Model |
|---|---|---|
| **1. Planner** | Parses query → category, budget, purpose, search queries | LLaMA 3.3 70B (Groq) |
| **2. Search** | Executes Tavily searches, extracts product candidates | LLaMA 3.3 70B (Groq) |
| **3. Review** | Fetches user reviews, generates pros/cons, sentiment | LLaMA 3.3 70B (Groq) |
| **4. Price** | Checks multi-site pricing, filters by budget | LLaMA 3.3 70B (Groq) |
| **5. Comparison** | Builds weighted spec-scorecard matrix | LLaMA 3.3 70B (Groq) |
| **6. Decision** | Issues final recommendation with narrative reasoning | LLaMA 3.3 70B (Groq) |

> Agents 3 (Review) and 4 (Price) run **in parallel** via `asyncio.gather()` for speed.

---

## 📁 Project Structure

```
AI-Shooping-Agent/
├── backend/
│   ├── agents/
│   │   └── agents.py          # All 6 LangGraph agent nodes + graph compiler
│   ├── api/
│   │   └── v1/
│   │       ├── dependencies.py    # JWT auth guards
│   │       └── routes/
│   │           ├── auth.py        # Register, Login, Refresh, Logout, /me
│   │           ├── search.py      # Search jobs + SSE streaming + history
│   │           ├── profiles.py    # Family profiles CRUD
│   │           ├── wishlist.py    # Wishlist management
│   │           └── notifications.py  # In-app notifications
│   ├── core/
│   │   ├── config.py          # Pydantic Settings (env vars)
│   │   ├── database.py        # SQLAlchemy async engine + sessions
│   │   ├── memory.py          # Qdrant vector memory store
│   │   └── security.py        # JWT + bcrypt password hashing
│   ├── models/
│   │   └── models.py          # SQLAlchemy ORM models
│   ├── schemas/
│   │   └── schemas.py         # Pydantic request/response schemas
│   ├── workers/
│   │   ├── celery_app.py      # Celery + Redis configuration
│   │   └── tasks.py           # Price monitoring background task
│   ├── alembic/               # DB migration scripts
│   ├── main.py                # FastAPI app entrypoint
│   ├── requirements.txt       # Python dependencies
│   ├── .env.example           # Environment variable template
│   └── .env                   # 🔒 Secret keys (not committed)
│
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx           # Main SPA — Auth, Dashboard, Search, Results
│       │   ├── layout.tsx         # Root layout
│       │   └── report/[id]/       # Shareable report viewer
│       ├── components/
│       │   ├── auth/
│       │   │   └── AuthForm.tsx       # Login/Register form
│       │   ├── dashboard/
│       │   │   ├── DashboardView.tsx  # Search input + suggested queries
│       │   │   └── WishlistView.tsx   # Wishlist management UI
│       │   ├── layout/
│       │   │   ├── Header.tsx         # Top nav + notifications
│       │   │   └── Sidebar.tsx        # Navigation + profile switcher
│       │   └── search/
│       │       ├── ReportViewer.tsx   # Full results renderer (6 sections)
│       │       └── StreamProgress.tsx # Real-time SSE agent progress UI
│       └── lib/
│           └── api.ts             # Central BACKEND_URL config (env-aware)
│
├── scripts/
│   └── check_limits.py        # Dev utility: API rate limit checker
├── docker-compose.yml         # PostgreSQL + Redis + Qdrant + Backend + Frontend
├── implementation_plan.md     # Full 9-phase engineering plan
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+
- Docker Desktop (for PostgreSQL + Redis, optional for dev)

### 1. Clone the Repository

```bash
git clone https://github.com/akshat111/AI-Shooping-agent.git
cd AI-Shooping-agent
```

### 2. Backend Setup

```bash
cd backend

# Create & activate virtual environment
python -m venv .venv
.venv\Scripts\activate       # Windows
# source .venv/bin/activate  # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Create .env file
copy .env.example .env       # Windows
# cp .env.example .env       # macOS/Linux
```

Edit `backend/.env` with your API keys:

```env
# Database (SQLite for local dev, PostgreSQL for production)
DATABASE_URL=sqlite+aiosqlite:///./shopping_agent.db

# JWT Secret
SECRET_KEY=your-super-secret-key-change-in-production
ACCESS_TOKEN_EXPIRE_MINUTES=10080

# Required API Keys
GROQ_API_KEY=gsk_your_groq_key_here        # Free at console.groq.com
TAVILY_API_KEY=tvly-your_tavily_key_here   # Free at tavily.com

# Optional (for better embeddings in memory)
OPENAI_API_KEY=sk-...    # Optional
GEMINI_API_KEY=...       # Optional
```

### 3. Database Migrations

```bash
# From the project root (not inside backend/)
alembic -c backend/alembic.ini upgrade head
```

### 4. Run the Backend

```bash
# From project root
backend\.venv\Scripts\python -m backend.main
```

Backend runs at **http://localhost:8080**  
Swagger docs at **http://localhost:8080/docs**

### 5. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at **http://localhost:3000**

---

## 🔑 Getting Your Free API Keys

| API | Where to Get | Cost |
|---|---|---|
| **Groq** (LLM) | [console.groq.com](https://console.groq.com) | 🆓 Free tier available |
| **Tavily** (Web Search) | [tavily.com](https://tavily.com) | 🆓 Free tier available |

> **Note:** Both Groq and Tavily offer generous free tiers sufficient for development and personal use.

---

## 🐳 Docker Setup (Optional — for Production DB)

For PostgreSQL + Redis + Qdrant instead of SQLite:

```bash
docker-compose up -d
```

Then update `DATABASE_URL` in `.env`:
```env
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/ai_shopping_agent
```

---

## 📡 API Reference

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Create new account |
| `POST` | `/api/v1/auth/login` | Login → access + refresh tokens |
| `POST` | `/api/v1/auth/refresh` | Refresh access token |
| `POST` | `/api/v1/auth/logout` | Invalidate refresh token |
| `GET` | `/api/v1/auth/me` | Get current user info |

### Search (Core Feature)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/search` | Start a new search job → returns `job_id` |
| `GET` | `/api/v1/search/{job_id}/stream` | SSE stream — real-time agent progress |
| `GET` | `/api/v1/search/{job_id}/result` | Fetch final result after completion |
| `GET` | `/api/v1/search/history` | Get search history for a profile |
| `GET` | `/api/v1/search/history/{id}` | Get a specific historical search result |

### Family Profiles

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/profiles` | List all profiles |
| `POST` | `/api/v1/profiles` | Create a profile |
| `PATCH` | `/api/v1/profiles/{id}` | Update a profile |
| `DELETE` | `/api/v1/profiles/{id}` | Delete a profile |

### Wishlist & Price Monitoring

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/wishlist` | List wishlist items |
| `POST` | `/api/v1/wishlist` | Add item with target price |
| `PATCH` | `/api/v1/wishlist/{id}` | Update target price / status |
| `DELETE` | `/api/v1/wishlist/{id}` | Remove item |

### Notifications

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/notifications` | List all notifications |
| `PATCH` | `/api/v1/notifications/{id}/read` | Mark as read |
| `POST` | `/api/v1/notifications/read-all` | Mark all as read |
| `DELETE` | `/api/v1/notifications/{id}` | Delete notification |

### Example Search Request

```bash
# 1. Create search job
curl -X POST http://localhost:8080/api/v1/search \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query": "best gaming smartphone under 30000", "profile_id": "your-profile-uuid"}'

# Returns: {"job_id": "abc-123", "status": "accepted"}

# 2. Stream progress (Server-Sent Events)
curl http://localhost:8080/api/v1/search/abc-123/stream

# 3. Get final result
curl http://localhost:8080/api/v1/search/abc-123/result
```

---

## 🧠 How Personal Memory Works

Every time a search completes, the agent:

1. **Extracts preferences** from the query and recommendation using LLM
   - e.g., *"User prefers Lenovo laptops"*, *"User prioritizes battery life"*
2. **Generates a vector embedding** of the preference text
3. **Stores it in Qdrant** (local disk or Qdrant Cloud), tagged to the profile

On the **next search**, before the Planner Agent runs:
- Qdrant is queried for semantically similar past memories
- Top matches are injected into the planner prompt as context
- Recommendations become personalized over time 🎯

---

## 🧪 Running Tests

```bash
# From project root
backend\.venv\Scripts\python -m pytest backend/test_wishlist.py -v
```

Tests cover:
- Health check endpoint
- Full Wishlist CRUD (create → list → update → delete)
- Notifications API (create → fetch → mark read → delete)

---

## ⚙️ Background Price Monitoring

The Celery worker checks wishlist prices every 6 hours:

```bash
# Terminal 1 — Start Redis (via Docker)
docker-compose up redis -d

# Terminal 2 — Start Celery Worker
cd backend
celery -A workers.celery_app worker --loglevel=info

# Terminal 3 — Start Celery Beat Scheduler
celery -A workers.celery_app beat --loglevel=info
```

When a product's price drops to or below the target price:
- Wishlist item status changes to `"triggered"`
- An in-app notification is created
- Email notification is logged (email provider integration ready)

---

## 🛡️ Security

- **Passwords** hashed with `bcrypt` (cost factor 12)
- **JWT access tokens** expire in 7 days (configurable)
- **Refresh tokens** stored as hashed values in DB (rotation on every refresh)
- **CORS** configured (restrict origins in production)
- **Global rate limiting** via `slowapi` — 100 requests/minute per IP across all endpoints
- **All search routes authenticated** — profile ownership verified before job creation/streaming
- **No secrets committed** — all via `.env` (gitignored), `.env.example` provided

---

## 🗺️ Roadmap

| Phase | Status | Description |
|---|---|---|
| 1 — Foundation | ✅ Done | Project scaffold, Docker, DB schema |
| 2 — Authentication | ✅ Done | JWT auth, register/login, profiles |
| 3 — Dashboard & Search UI | ✅ Done | SSE streaming, history, wishlist |
| 4 — Agent Pipeline | ✅ Done | All 6 LangGraph agents live |
| 5 — Results UI | ✅ Done | Full report, comparison matrix |
| 6 — Personal Memory | ✅ Done | Qdrant vector memory, preference extraction |
| 7 — Wishlist & Monitoring | ✅ Done | Celery price alerts, notifications |
| 8 — Monetization | 🔜 Planned | Razorpay, plan enforcement, affiliate links |
| 9 — Production Readiness | 🔜 Planned | CI/CD, observability, deployment |

---

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License.

---

<div align="center">

Built with ❤️ by **Akshat** | Powered by LangGraph + Groq + Tavily

⭐ **Star this repo if it helped you!** ⭐

</div>
