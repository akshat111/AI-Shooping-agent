# AI Shopping Agent — Phase-Wise Implementation Plan
Role: Staff+ AI Engineer · Product Architect · Tech Lead  
Stack: Next.js · FastAPI · PostgreSQL · Redis · Qdrant · LangGraph · GPT-4o / Gemini  
Target: Production-grade, multi-tenant, scalable SaaS  

## Executive Summary
The AI Shopping Agent replaces the manual, multi-tab research process with an autonomous multi-agent pipeline. A user submits a natural-language query; specialized agents fan out across the internet, aggregate reviews/Reddit/prices, and return a structured, justified recommendation — all in one place.

The project is broken into 9 phases, from project scaffolding to production deployment. Each phase is independently testable and produces a shippable increment.

## Architecture Overview

```
User (Next.js Frontend)
        │
        ▼
API Gateway (FastAPI)
        │
   ┌────┴────────────────────────────────────┐
   │            LangGraph Orchestrator        │
   │                                          │
   │  Planner → Search → Review → Reddit      │
   │  → Price → Comparison → Decision         │
   └──────────────────────────────────────────┘
        │
   ┌────┴──────────────────┐
   │  Data Layer            │
   │  PostgreSQL (primary)  │
   │  Redis (cache/queue)   │
   │  Qdrant (vectors)      │
   └───────────────────────┘
```

---

## Phase 1 — Project Foundation & Monorepo Setup
**Duration estimate**: 2–3 days  
**Goal**: Establish the entire project skeleton so every future phase plugs in cleanly.

### 1.1 Monorepo Structure
```
ai-shopping-agent/
├── apps/
│   ├── frontend/          # Next.js 14 (App Router)
│   └── backend/           # FastAPI
├── packages/
│   ├── agents/            # LangGraph agent definitions
│   ├── db/                # Alembic migrations + SQLAlchemy models
│   └── shared/            # Shared types, constants, utilities
├── infra/
│   ├── docker-compose.yml
│   └── nginx/
├── .env.example
├── README.md
└── Makefile
```

### 1.2 Backend Scaffold (FastAPI)
FastAPI with async support (`asyncio`). Project layout following Clean Architecture:
```
backend/
├── api/
│   ├── v1/
│   │   ├── routes/       # auth, user, search, wishlist, profile
│   │   └── dependencies/ # auth guards, DB sessions
│   └── middleware/       # CORS, logging, rate limiting
├── core/
│   ├── config.py         # Pydantic Settings
│   ├── security.py       # JWT / password hashing
│   └── logging.py        # Structured JSON logs
├── agents/               # LangGraph agent nodes
├── services/             # Business logic layer
├── repositories/         # DB query layer
├── models/               # SQLAlchemy ORM models
├── schemas/              # Pydantic request/response schemas
└── main.py
```
* **Dependency management**: `uv` (fast) with `pyproject.toml`
* **Key dependencies**: `fastapi`, `uvicorn`, `sqlalchemy[asyncio]`, `alembic`, `pydantic-settings`, `python-jose`, `passlib[bcrypt]`, `langgraph`, `langchain`, `httpx`, `redis[asyncio]`, `qdrant-client`

### 1.3 Frontend Scaffold (Next.js 14)
* Next.js 14 App Router with TypeScript strict mode
* Tailwind CSS + `shadcn/ui` component library
* Zustand for global state (auth, search results, profiles)
* React Query (TanStack Query v5) for server state + caching
* `axios` for API calls with interceptors
```
frontend/
├── app/
│   ├── (auth)/          # login, register pages
│   ├── (dashboard)/     # protected routes
│   └── layout.tsx
├── components/
│   ├── ui/              # shadcn components
│   ├── auth/
│   ├── dashboard/
│   └── search/
├── lib/
│   ├── api.ts           # axios instance + interceptors
│   ├── auth.ts          # token management
│   └── store.ts         # Zustand stores
└── types/               # TypeScript interfaces
```

### 1.4 Infrastructure
Docker Compose for local dev:
* PostgreSQL 16
* Redis 7
* Qdrant
* Backend (FastAPI)
* Frontend (Next.js)
* Nginx (reverse proxy)
* `.env.example` with all required environment variables
* `Makefile` with commands: `make dev`, `make migrate`, `make test`, `make lint`

### 1.5 Database — Initial Schema (Alembic)
Core tables in Phase 1:
```sql
users            -- id, email, name, hashed_password, plan, created_at
sessions         -- id, user_id, token_hash, expires_at
family_profiles  -- id, user_id, name, preferences (JSONB)
search_history   -- id, profile_id, query, result (JSONB), created_at
wishlist_items   -- id, profile_id, product_name, target_price, status
```

#### Deliverables
* Monorepo with all folders and config files
* Docker Compose running all services
* FastAPI health check endpoint (`GET /api/v1/health`)
* Next.js app running on port 3000
* Alembic initial migration applied
* `.env.example` documented

---

## Phase 2 — Authentication & User Management
**Duration estimate**: 2–3 days  
**Goal**: Secure, production-ready auth system with JWT + refresh tokens.

### 2.1 Backend — Auth Module
Endpoints:
| Method | Path | Description |
| :--- | :--- | :--- |
| POST | `/api/v1/auth/register` | Register new user |
| POST | `/api/v1/auth/login` | Login, returns access + refresh tokens |
| POST | `/api/v1/auth/refresh` | Refresh access token |
| POST | `/api/v1/auth/logout` | Invalidate refresh token |
| GET | `/api/v1/auth/me` | Get current user profile |
| PATCH | `/api/v1/auth/me` | Update profile |

* **Security**:
  * bcrypt password hashing (cost factor 12)
  * JWT access tokens — 15-minute expiry
  * Refresh tokens — 30-day expiry, stored hashed in DB
  * Rate limiting on auth endpoints via `slowapi`
  * Input validation via Pydantic schemas

### 2.2 Frontend — Auth Pages
* **Register Page (`/register`)**:
  * Name, Email, Password, Confirm Password fields
  * Client-side + server-side validation
  * Password strength indicator
  * Redirect to dashboard on success
* **Login Page (`/login`)**:
  * Email + Password
  * "Remember me" (extends refresh token)
  * Redirect to originally requested URL after login
  * Error states (invalid credentials, account locked)
* **Auth State Management (Zustand)**:
  * Token storage in `httpOnly` cookies (secure)
  * Auto-refresh logic with `axios` interceptors
  * Protected route HOC / middleware

### 2.3 Middleware
* Next.js middleware (`middleware.ts`) for route protection
* Redirect unauthenticated users to `/login`
* Redirect authenticated users away from auth pages

#### Deliverables
* All auth endpoints with tests
* JWT + refresh token flow working
* Register + Login pages with full validation
* Protected route middleware
* Auto token refresh on 401

---

## Phase 3 — Dashboard & Search Interface
**Duration estimate**: 3–4 days  
**Goal**: The core user interface — beautiful dashboard with natural-language search.

### 3.1 Dashboard Layout
* **Sidebar Navigation**:
  * Logo + brand name
  * New Search
  * Search History
  * Wishlist
  * Family Profiles
  * Settings
  * Logout
* **Main Content Area**:
  * Greeting: *Good morning, Akshat 👋*
  * Quick stats: Searches today, Wishlist items, Active profiles
  * Recent searches (last 5, clickable to re-run)
  * "Start a new search" CTA

### 3.2 Search Interface
* **Search Bar** (center of dashboard):
```
╔══════════════════════════════════════════════╗
║  🔍 What are you looking for today?          ║
║  ─────────────────────────────────────────── ║
║  Best laptop under ₹70,000 for AI dev...     ║
║                          [  Search  →  ]     ║
╚══════════════════════════════════════════════╝
```
* **Features**:
  * Large, prominent input with placeholder examples (typewriter animation)
  * Example query chips below: "Best phone under ₹40K", "Gaming laptop under ₹90K"
  * Query history suggestions (dropdown as user types)
  * Keyboard shortcut: `Cmd/Ctrl + K` to focus

### 3.3 Search Results — Streaming UI
Once search is submitted, the UI transitions to a results page with live streaming updates:
```
╔══════════════════════════════════════════════╗
║  🤖 Agent Working...                         ║
║  ──────────────────────────────────────────  ║
║  ✅ Planner Agent — Query analyzed           ║
║  ⏳ Search Agent — Searching Amazon...       ║
║  ○  Review Agent — Waiting...                ║
║  ○  Reddit Agent — Waiting...                ║
║  ○  Price Agent — Waiting...                 ║
║  ○  Comparison Agent — Waiting...            ║
║  ○  Decision Agent — Waiting...              ║
╚══════════════════════════════════════════════╝
```
* Server-Sent Events (SSE) from FastAPI for real-time agent progress
* Each step animates from pending → active → complete
* Smooth transition when all steps complete → final results revealed

### 3.4 Backend — Search Endpoint (Stub)
* `POST /api/v1/search`
  * Body: `{ "query": "...", "profile_id": "..." }`
  * Response: `202 Accepted` + `{ "job_id": "..." }`
* `GET /api/v1/search/{job_id}/stream` → SSE stream
* `GET /api/v1/search/{job_id}/result` → Final result
* Jobs tracked in Redis with TTL
* Results persisted in `search_history` table

#### Deliverables
* Full dashboard layout with sidebar navigation
* Search bar with animations and example chips
* Agent progress UI with SSE streaming
* Search endpoint (stub returns mock data)
* Search history list page
* Mobile-responsive layout

---

## Phase 4 — Core Agent Pipeline (LangGraph)
**Duration estimate**: 5–7 days  
**Goal**: Implement the full multi-agent pipeline with real internet research.

### 4.1 LangGraph Architecture
Each agent is a LangGraph node with a defined input/output schema. The graph is a directed acyclic DAG (with conditional routing for errors/retries).

```python
# Graph structure
graph = StateGraph(ShoppingState)
graph.add_node("planner", planner_agent)
graph.add_node("search", search_agent)
graph.add_node("review", review_agent)
graph.add_node("reddit", reddit_agent)
graph.add_node("price", price_agent)
graph.add_node("comparison", comparison_agent)
graph.add_node("decision", decision_agent)

graph.set_entry_point("planner")
graph.add_edge("planner", "search")
graph.add_edge("search", "review")
graph.add_edge("search", "reddit")   # parallel
graph.add_edge("search", "price")    # parallel
graph.add_edge(["review", "reddit", "price"], "comparison")
graph.add_edge("comparison", "decision")
```

* **Shared State (`ShoppingState`)**:
```python
class ShoppingState(TypedDict):
    query: str
    profile: UserProfile
    plan: QueryPlan
    products: list[Product]
    reviews: dict[str, ReviewSummary]
    reddit_data: dict[str, RedditInsights]
    price_data: dict[str, PriceComparison]
    comparison: ComparisonTable
    recommendation: FinalRecommendation
    errors: list[str]
    sse_callback: Callable  # for streaming updates
```

### 4.2 Agent 1 — Planner Agent
* **Input**: Raw user query
* **Output**: Structured `QueryPlan`
```python
class QueryPlan(BaseModel):
    category: str           # "laptop", "phone", "appliance"
    budget_min: int | None
    budget_max: int
    currency: str           # "INR"
    purpose: list[str]      # ["AI development", "gaming"]
    priorities: list[str]   # ["performance", "battery"]
    constraints: list[str]  # ["must have dedicated GPU"]
    search_queries: list[str]  # optimized queries for search agents
```
* **Implementation**: LLM call with structured output (Pydantic model parsing)
* **Model**: GPT-4o-mini (cost-efficient for planning)

### 4.3 Agent 2 — Search Agent
* **Input**: `QueryPlan.search_queries`
* **Output**: `list[Product]`
* **Strategy**:
  * Tavily Search API (primary) — returns clean structured results from e-commerce sites
  * SerpAPI (fallback) — Google Shopping results
  * Direct scraping via `httpx` + `BeautifulSoup` for Amazon/Flipkart where APIs don't cover
* **Product schema**:
```python
class Product(BaseModel):
    name: str
    brand: str
    model: str
    category: str
    price: int
    currency: str
    source_url: str
    source_site: str
    specifications: dict[str, Any]
    image_url: str | None
    availability: bool
```
* **Deduplication**: Products grouped by model name using fuzzy matching (`rapidfuzz`).

### 4.4 Agent 3 — Review Agent
* **Input**: `list[Product]`
* **Output**: `dict[str, ReviewSummary]` (keyed by product model)
* **Strategy**:
  * Search for reviews on Amazon, Flipkart, GSMArena (phones), NotebookCheck (laptops), etc.
  * Aggregate review text
  * LLM call to summarize into structured pros/cons
```python
class ReviewSummary(BaseModel):
    product_model: str
    overall_sentiment: float  # 0-1 scale
    pros: list[str]
    cons: list[str]
    key_highlights: list[str]
    review_count: int
    sources: list[str]
```
* **Model**: GPT-4o-mini with long-context prompting

### 4.5 Agent 4 — Reddit Agent
* **Input**: `QueryPlan` + `list[Product]`
* **Output**: `dict[str, RedditInsights]`
* **Strategy**:
  * Reddit API (`PRAW`) to search subreddits: `r/india`, `r/IndianGaming`, `r/OnePlus`, `r/laptops`, `r/IndiaInvestments`, etc.
  * Search for each product + category discussion threads
  * Extract top comments and sentiment
```python
class RedditInsights(BaseModel):
    product_model: str
    subreddits_searched: list[str]
    post_count: int
    real_world_pros: list[str]
    real_world_cons: list[str]
    long_term_insights: list[str]   # 6-12 month owner feedback
    community_verdict: str
    top_post_urls: list[str]        # source links for transparency
```
* **Model**: LLM for synthesis of Reddit comments

### 4.6 Agent 5 — Price Comparison Agent
* **Input**: `list[Product]`
* **Output**: `dict[str, PriceComparison]`
* **Strategy**:
  * Fetch current prices from: Amazon, Flipkart, Croma, Reliance Digital
  * Use Tavily/SerpAPI for current pricing data
  * Detect sale/coupon indicators
```python
class PriceComparison(BaseModel):
    product_model: str
    prices: list[PriceEntry]   # {site, price, url, in_stock, coupon}
    lowest_price: int
    lowest_price_site: str
    price_trend: str           # "stable" | "dropping" | "rising"
```

### 4.7 Agent 6 — Comparison Agent
* **Input**: Products + Reviews + Reddit + Prices
* **Output**: `ComparisonTable`
  * Normalizes all data into a unified scoring rubric
  * Weighted scoring based on user's `QueryPlan.priorities`
  * Generates side-by-side comparison matrix
```python
class ComparisonTable(BaseModel):
    products: list[str]
    features: list[ComparisonFeature]  # {name, values_per_product, winner}
    scores: dict[str, float]           # product → weighted score (0-10)
    ranked: list[str]                  # products ordered by score
```

### 4.8 Agent 7 — Decision Agent
* **Input**: All previous outputs
* **Output**: `FinalRecommendation`
```python
class FinalRecommendation(BaseModel):
    top_pick: str
    top_pick_reason: str         # narrative explanation
    runner_up: str | None
    runner_up_reason: str | None
    buy_link: str                # best price URL
    trade_offs: list[str]        # honest trade-offs of top pick
    not_recommended: list[str]   # products to avoid + why
    confidence_score: float      # 0-1
    generated_at: datetime
```
* **Model**: GPT-4o (full model for final reasoning)

### 4.9 Pipeline Execution
* **Async parallel execution**: `review`, `reddit`, and `price` agents run concurrently using `asyncio.gather()`
* **Error handling**: if one agent fails, pipeline continues with partial data + error flag
* **Retry logic**: exponential backoff on transient API failures
* **SSE streaming**: each agent emits progress events before/after execution

#### Deliverables
* All 7 LangGraph agents implemented
* Parallel execution (`review` + `reddit` + `price`)
* SSE streaming of agent progress
* Error handling + partial result support
* End-to-end test: real query → final recommendation
* Rate limiting on external API calls

---

## Phase 5 — Results UI & Report Rendering
**Duration estimate**: 3–4 days  
**Goal**: Render the agent output in a beautiful, structured, interactive report.

### 5.1 Results Page Sections
* **Section A — Query Understanding**
  * Parsed plan displayed: category, budget, purpose, priorities
  * "Is this right?" feedback button
* **Section B — Products Found**
  * Card grid of candidate products
  * Image, name, price range, source badges (Amazon, Flipkart...)
* **Section C — Review Summaries**
  * Per-product expandable cards
  * Pros (green ✅) / Cons (red ❌) formatted cleanly
  * Sentiment score bar
* **Section D — Reddit Insights**
  * Real user experiences per product
  * Long-term ownership notes
  * Clickable source Reddit links
* **Section E — Price Comparison Table**
  * Responsive table: Product × Site → Price
  * "Best price" row highlighted
  * Direct "Buy Now" links
* **Section F — Comparison Matrix**
  * Sticky-header comparison table
  * Winner highlighted per row (feature)
  * Overall score with animated progress bars
* **Section G — Final Recommendation** (hero section)
  * Prominent card: top pick with reasoning narrative
  * Runner-up mention
  * Honest trade-offs
  * "Buy Now" CTA button (affiliate link ready)
  * Share button (export as PDF / link)

### 5.2 UX Details
* Results page is shareable (public slug, no auth required to view)
* "Run this search again" button
* Save to search history automatically
* Print/PDF export of the full report

#### Deliverables
* All result sections rendered
* Responsive and mobile-friendly
* Shareable result links
* PDF export

---

## Phase 6 — Personal Memory & Family Profiles
**Duration estimate**: 3–4 days  
**Goal**: Make every recommendation personalized using user history and family profiles.

### 6.1 Personal Memory (Vector Memory)
* **How it works**:
  * After every search, a memory embedding is stored in Qdrant.
  * Before the Planner Agent runs, relevant past searches are retrieved (semantic similarity).
  * Injected into the planner prompt as context.
* **Memory schema**:
```python
class UserMemory(BaseModel):
    user_id: str
    profile_id: str
    type: str              # "preference" | "purchase" | "search"
    content: str           # natural language description
    metadata: dict         # brand, category, price_range, etc.
    embedding: list[float]
    created_at: datetime
```
* **Memory types**:
  * Explicit preferences: *"User prefers Lenovo laptops"*
  * Implicit preferences: derived from search patterns
  * Negative preferences: *"User dislikes heavy laptops"*
* **Preference extraction**: After each search, LLM extracts learnable preferences and stores them.

### 6.2 Family Profiles
* **Backend Endpoints**:
```
GET    /api/v1/profiles               # list all profiles
POST   /api/v1/profiles               # create profile
GET    /api/v1/profiles/{id}          # get profile
PATCH  /api/v1/profiles/{id}          # update profile
DELETE /api/v1/profiles/{id}          # delete profile
```
* **Profile schema**:
```python
class FamilyProfile(BaseModel):
    id: UUID
    user_id: UUID
    name: str              # "Mom", "Dad", "Brother"
    avatar_emoji: str      # "👩", "👨", "👦"
    preferences: dict      # category interests, brands, budget ranges
    search_count: int
    created_at: datetime
```
* **Frontend Components**:
  * Profile selector on dashboard (avatar grid)
  * Currently active profile shown in header
  * Per-profile search history

### 6.3 Memory-Augmented Recommendations
Before search: *"Based on Akshat's history, he prefers Lenovo, values upgradeability, budget usually ₹60K–80K."*

This context is prepended to the Planner Agent prompt, making recommendations increasingly personalized over time.

#### Deliverables
* Qdrant integration for memory storage
* Preference extraction after each search
* Family profiles CRUD (API + UI)
* Profile switching in dashboard
* Memory-augmented planner prompt

---

## Phase 7 — Wishlist & Price Monitoring
**Duration estimate**: 3–4 days  
**Goal**: Let users track products and get notified when prices drop to target.

### 7.1 Wishlist Management
* **Backend Endpoints**:
```
GET    /api/v1/wishlist               # list wishlist items
POST   /api/v1/wishlist               # add item
PATCH  /api/v1/wishlist/{id}          # update target price
DELETE /api/v1/wishlist/{id}          # remove item
```
* **Wishlist item schema**:
```python
class WishlistItem(BaseModel):
    id: UUID
    profile_id: UUID
    product_name: str
    product_url: str | None
    current_price: int | None
    target_price: int          # alert threshold
    category: str
    status: str               # "monitoring" | "triggered" | "purchased"
    last_checked_at: datetime
    created_at: datetime
```

### 7.2 Price Monitoring (Background Worker)
* **Architecture**:
  * Celery + Redis as task queue
  * Celery Beat for scheduled price checks (every 6 hours)
  * Price fetched using the same Price Comparison Agent
  * If `current_price` <= `target_price` → trigger notification
* **Notification channels (MVP)**:
  * In-app notification (stored in DB, shown in UI)
  * Email notification (via Resend or SendGrid)

### 7.3 Notifications Center
* **Frontend**:
  * Bell icon in header with unread badge
  * Notification dropdown: *"PS5 dropped to ₹43,999! Target: ₹45,000 ✅"*
  * Mark as read / dismiss
  * Notification history page

#### Deliverables
* Wishlist CRUD (API + UI)
* Celery worker + Beat scheduler
* Price monitoring job
* Email notification on trigger
* In-app notification system
* Notification center UI

---

## Phase 8 — Monetization & Plan Enforcement
**Duration estimate**: 2–3 days  
**Goal**: Implement Free vs Premium plan with usage limits.

### 8.1 Plan Definitions
| Feature | Free | Premium (₹299–₹999/mo) |
| :--- | :--- | :--- |
| Searches/day | 3 | Unlimited |
| Family profiles | 1 (self only) | Up to 6 |
| Wishlist items | 5 | Unlimited |
| Price monitoring | ❌ | ✅ |
| Personal memory | Basic | Full |
| Search history | 7 days | Forever |
| Report export (PDF) | ❌ | ✅ |
| Email notifications | ❌ | ✅ |

### 8.2 Usage Tracking
* `usage_quotas` table: tracks daily search count per user
* Redis counter for fast real-time quota checks
* Middleware: check quota before every search request
* Return `402 Payment Required` when quota exceeded

### 8.3 Payment Integration
* Razorpay (Indian payment gateway, INR support)
* Subscription plans with monthly/annual billing
* Webhook handling for payment events
* Upgrade/downgrade/cancel flows
* **Endpoints**:
```
POST /api/v1/billing/create-subscription
POST /api/v1/billing/webhook              # Razorpay webhook
GET  /api/v1/billing/status
DELETE /api/v1/billing/cancel
```

### 8.4 Affiliate Link Integration
* All "Buy Now" links wrapped with affiliate tracking parameters
* `affiliate_clicks` table for tracking
* Amazon Associates, Flipkart Affiliate, Croma Affiliate programs

#### Deliverables
* Plan definitions in DB
* Usage quota enforcement middleware
* Razorpay subscription integration
* Upgrade/downgrade UI
* Affiliate link wrapping
* Billing history page

---

## Phase 9 — Production Readiness, Observability & Deployment
**Duration estimate**: 3–5 days  
**Goal**: Make the system production-grade, observable, and deployable.

### 9.1 Observability Stack
* Structured logging (JSON) via `structlog` (backend) + Datadog/Loki
* Distributed tracing — OpenTelemetry → Jaeger or Datadog APM
* Metrics — Prometheus + Grafana dashboards:
  * Search latency (p50, p95, p99)
  * Agent success/failure rates
  * API error rates
  * Active users / searches per hour
* Error tracking — Sentry (frontend + backend)
* Uptime monitoring — Betterstack or UptimeRobot

### 9.2 Performance Optimizations
* **Redis caching**:
  * Agent results cached by query hash (TTL: 4 hours)
  * User profile/preferences cached (TTL: 5 minutes)
* **Database**:
  * Query optimization with `EXPLAIN ANALYZE`
  * Indexes on: `user_id`, `profile_id`, `created_at`, `status`
  * Connection pooling via `asyncpg` + `pgBouncer`
* **Frontend**:
  * `next/image` optimization
  * Code splitting per route
  * Static assets on CDN

### 9.3 Security Hardening
* HTTPS only (enforce via HSTS header)
* Input sanitization on all endpoints
* SQL injection prevention (ORM-only queries)
* API rate limiting per user + IP (`slowapi`)
* CORS strict configuration
* Secrets management via environment variables (never hardcoded)
* Dependency vulnerability scanning (`pip-audit`, `npm audit`)
* Regular dependency updates

### 9.4 CI/CD Pipeline
GitHub Actions workflows:
* `test.yml` — Run `pytest` + `Jest` on every PR
* `lint.yml` — `ruff` (Python) + `ESLint`/`Prettier` (TypeScript)
* `build.yml` — Docker image build + push to registry
* `deploy.yml` — Deploy to staging on `main` push, production on tag

### 9.5 Deployment Architecture
```
Internet → Cloudflare (CDN + DDoS) → Nginx Load Balancer
              ├── Next.js (Vercel or self-hosted)
              └── FastAPI (2x Uvicorn workers, Railway / Render / VPS)
                    ├── PostgreSQL (Supabase or RDS)
                    ├── Redis (Upstash or ElastiCache)
                    ├── Qdrant Cloud
                    └── Celery Workers (2x)
```

#### Deliverables
* Structured logging + Sentry integration
* Prometheus metrics + Grafana dashboard
* Redis caching for agent results
* Database indexes + connection pooling
* GitHub Actions CI/CD
* Production deployment (staging + prod)
* Load testing with Locust

---

## Phase Summary Table
| Phase | Name | Duration | Key Output |
| :--- | :--- | :--- | :--- |
| 1 | Foundation & Monorepo | 2–3 days | Scaffolded project, Docker, DB schema |
| 2 | Authentication | 2–3 days | JWT auth, register/login UI |
| 3 | Dashboard & Search UI | 3–4 days | Dashboard, search bar, SSE progress UI |
| 4 | Agent Pipeline | 5–7 days | All 7 LangGraph agents live |
| 5 | Results UI | 3–4 days | Full report rendering, PDF export |
| 6 | Memory & Profiles | 3–4 days | Qdrant memory, family profiles |
| 7 | Wishlist & Monitoring | 3–4 days | Price alerts, Celery, notifications |
| 8 | Monetization | 2–3 days | Razorpay, plan enforcement, affiliate |
| 9 | Production Readiness | 3–5 days | CI/CD, monitoring, deployment |
| **Total** | | **~26–37 days** | **Production-ready SaaS** |

---

## Open Questions

> [!IMPORTANT]
> **LLM Provider**: Which provider do you want to use — OpenAI (GPT-4o), Google (Gemini 1.5 Pro), or Anthropic (Claude)? Recommendation: GPT-4o for agent reasoning, with fallback to Gemini for cost optimization.

> [!IMPORTANT]
> **Search API**: Do you have access to Tavily or SerpAPI? These are the primary data sources for the Search Agent. Without these, we rely on web scraping which has reliability concerns.

> [!IMPORTANT]
> **Reddit API**: Do you have a Reddit developer account for PRAW credentials? Reddit API is rate-limited for free tier.

> [!WARNING]
> **Deployment Target**: Where do you want to host — Vercel + Railway (simplest), AWS, GCP, or a VPS? This affects Phase 9 implementation.

> [!NOTE]
> **Payment Gateway**: Razorpay is recommended for INR billing. Do you have a Razorpay business account?

---

## Technical Debt Tracked from Day 1
* Web scraping (Phase 4) may break if sites change HTML structure → plan to replace with official APIs
* Reddit free tier has rate limits → plan to implement queue + batching
* LLM costs scale with usage → add caching and prompt optimization in Phase 9
