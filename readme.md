# Twiggy Genie — MCP-Powered Food Ordering & AI Agent

Twiggy Genie exposes a food delivery commerce backend over the **Model Context Protocol (MCP)** using Streamable HTTP, allowing any MCP-compatible assistant (Claude Desktop, Cursor, MCP Inspector) or **Genie** (Twiggy's built-in streaming web agent) to search menus, manage carts, and place safe, guardrail-enforced orders.

## Live Demo

- **Web App (Customer & Hotel Partner):** https://twiggy-genie-site.vercel.app
- **GitHub Repository:** https://github.com/Ghost3306/twiggy-genie-aiopen-de

### Testing Both Sides
- **Customer App:** Sign up or log in on the main page (`https://twiggy-genie-site.vercel.app`). Use the restaurant browser or the **Genie Assistant** chat to search dishes, manage your cart, and place orders that respect your dietary preferences, allergens, and budget.
- **Hotel Partner Dashboard:** Click **"Are you a restaurant partner? Open Hotel Dashboard →"** below the login form (or visit `https://twiggy-genie-site.vercel.app/#/hotel`). Log in with any restaurant name from the dropdown (e.g., `Chaat Hub 1`) and password `root` to view incoming orders and advance statuses (`ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` or `CANCELLED`).

---

## Architecture Overview

- **Twiggy Commerce API (`twiggy-genie-backend/`):** FastAPI + async SQLAlchemy (SQLite for local dev, PostgreSQL for production). Handles JWT-based customer auth, dietary/allergen profiles, restaurant search with distance-based ETA, cart management, confirmation tokens, token-based hotel partner auth, and a background order-status simulator (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
- **Twiggy MCP Server (`/mcp`):** Remote MCP server built with the official MCP Python SDK (`mcp-2.4.1`) using Streamable HTTP transport (`streamable_http_app`) with `TransportSecuritySettings` configured for production hosting on Render and per-user Bearer token authentication.
- **Genie Web App (`twiggy-genie-frontend/`):** React + Vite + Tailwind UI deployed on Vercel featuring streaming chat replies, collapsible tool-call traces, a live cart panel, order tracking, and a state/hash-routed Hotel Partner Dashboard.
- **Evals (`evals/`):** End-to-end evaluation harness running the dataset's sample intents against the live MCP/agent flow.

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for design details (confirmation token lifecycle, hard guardrails, prompt-injection defense, and ask-vs-act logic).

---

## Project Structure

twiggy-genie-aiopen-de/
├── twiggy-genie-backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + mounts /mcp (Streamable HTTP)
│   │   ├── config.py            # Environment config & policy constants
│   │   ├── db.py                # Async database engine & session
│   │   ├── models.py            # ORM models (User, Restaurant, Dish, Cart, Order, ConfirmationToken)
│   │   ├── auth.py              # JWT & per-user Bearer token verification
│   │   ├── guardrails.py        # Hard-coded policy engine (diet, allergens, closed, budget)
│   │   ├── sanitizer.py         # Prompt-injection neutralization for untrusted menu text
│   │   ├── seed.py              # Idempotent dataset loader (120 restaurants, 3,000 dishes)
│   │   ├── mcp_server.py        # 8 MCP tools with typed schemas
│   │   ├── simulator.py         # Background order-status lifecycle simulator
│   │   └── api/
│   │       ├── eval.py          # POST /api/eval/token
│   │       ├── auth.py          # Signup / Login / Profile
│   │       ├── commerce.py      # Restaurants, Cart, Orders
│   │       └── chat.py          # Streaming Genie agent (SSE) calling /mcp
│   └── requirements.txt
├── twiggy-genie-frontend/       # React + Vite + Tailwind web app (Vercel)
│   └── src/
│       ├── App.jsx              # State & hash-based routing between Customer App and Hotel Dashboard
│       ├── api.js               # API & token helpers (customer JWT & hotel partner token)
│       └── components/
│           ├── AuthPage.jsx     # Customer login/signup + Hotel Partner entry button
│           ├── HomePage.jsx     # Restaurant discovery, cart, orders & Genie chat
│           └── HotelDashboard.jsx # Partner login & live kitchen order management
├── evals/
│   └── run_evals.py             # End-to-end intent evaluation script
├── tests/                       # Unit & integration tests
├── ARCHITECTURE.md
└── README.md

---

## Eval Harness & MCP Connection

### 1. Create an isolated eval user token
curl -X POST http://127.0.0.1:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Pune", "budget": 1000}'

### 2. Connect an MCP Client
Add the following configuration to your MCP client (Claude Desktop, Cursor, or MCP Inspector):

{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://127.0.0.1:8000/mcp",
      "headers": {
        "Authorization": "Bearer <EVAL_TOKEN>"
      }
    }
  }
}# Twiggy Genie — MCP-Powered Food Ordering & AI Agent

Twiggy Genie exposes a food delivery commerce backend over the **Model Context Protocol (MCP)** using Streamable HTTP, allowing any MCP-compatible assistant (Claude Desktop, Cursor, MCP Inspector) or **Genie** (Twiggy's built-in streaming web agent) to search menus, manage carts, and place safe, guardrail-enforced orders.

## Live Demo

- **Web App (Customer & Hotel Partner):** https://twiggy-genie-site.vercel.app
- **GitHub Repository:** https://github.com/Ghost3306/twiggy-genie-aiopen-de

### Testing Both Sides
- **Customer App:** Sign up or log in on the main page (`https://twiggy-genie-site.vercel.app`). Use the restaurant browser or the **Genie Assistant** chat to search dishes, manage your cart, and place orders that respect your dietary preferences, allergens, and budget.
- **Hotel Partner Dashboard:** Click **"Are you a restaurant partner? Open Hotel Dashboard →"** below the login form (or visit `https://twiggy-genie-site.vercel.app/#/hotel`). Log in with any restaurant name from the dropdown (e.g., `Chaat Hub 1`) and password `root` to view incoming orders and advance statuses (`ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` or `CANCELLED`).

---

## Architecture Overview

- **Twiggy Commerce API (`twiggy-genie-backend/`):** FastAPI + async SQLAlchemy (SQLite for local dev, PostgreSQL for production). Handles JWT-based customer auth, dietary/allergen profiles, restaurant search with distance-based ETA, cart management, confirmation tokens, token-based hotel partner auth, and a background order-status simulator (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`).
- **Twiggy MCP Server (`/mcp`):** Remote MCP server built with the official MCP Python SDK (`mcp-2.4.1`) using Streamable HTTP transport (`streamable_http_app`) with `TransportSecuritySettings` configured for production hosting on Render and per-user Bearer token authentication.
- **Genie Web App (`twiggy-genie-frontend/`):** React + Vite + Tailwind UI deployed on Vercel featuring streaming chat replies, collapsible tool-call traces, a live cart panel, order tracking, and a state/hash-routed Hotel Partner Dashboard.
- **Evals (`evals/`):** End-to-end evaluation harness running the dataset's sample intents against the live MCP/agent flow.

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for design details (confirmation token lifecycle, hard guardrails, prompt-injection defense, and ask-vs-act logic).

---

## Project Structure

twiggy-genie-aiopen-de/
├── twiggy-genie-backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + mounts /mcp (Streamable HTTP)
│   │   ├── config.py            # Environment config & policy constants
│   │   ├── db.py                # Async database engine & session
│   │   ├── models.py            # ORM models (User, Restaurant, Dish, Cart, Order, ConfirmationToken)
│   │   ├── auth.py              # JWT & per-user Bearer token verification
│   │   ├── guardrails.py        # Hard-coded policy engine (diet, allergens, closed, budget)
│   │   ├── sanitizer.py         # Prompt-injection neutralization for untrusted menu text
│   │   ├── seed.py              # Idempotent dataset loader (120 restaurants, 3,000 dishes)
│   │   ├── mcp_server.py        # 8 MCP tools with typed schemas
│   │   ├── simulator.py         # Background order-status lifecycle simulator
│   │   └── api/
│   │       ├── eval.py          # POST /api/eval/token
│   │       ├── auth.py          # Signup / Login / Profile
│   │       ├── commerce.py      # Restaurants, Cart, Orders
│   │       └── chat.py          # Streaming Genie agent (SSE) calling /mcp
│   └── requirements.txt
├── twiggy-genie-frontend/       # React + Vite + Tailwind web app (Vercel)
│   └── src/
│       ├── App.jsx              # State & hash-based routing between Customer App and Hotel Dashboard
│       ├── api.js               # API & token helpers (customer JWT & hotel partner token)
│       └── components/
│           ├── AuthPage.jsx     # Customer login/signup + Hotel Partner entry button
│           ├── HomePage.jsx     # Restaurant discovery, cart, orders & Genie chat
│           └── HotelDashboard.jsx # Partner login & live kitchen order management
├── evals/
│   └── run_evals.py             # End-to-end intent evaluation script
├── tests/                       # Unit & integration tests
├── ARCHITECTURE.md
└── README.md

---

## Eval Harness & MCP Connection

### 1. Create an isolated eval user token
curl -X POST http://127.0.0.1:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Pune", "budget": 1000}'

### 2. Connect an MCP Client
Add the following configuration to your MCP client (Claude Desktop, Cursor, or MCP Inspector):

{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://127.0.0.1:8000/mcp",
      "headers": {
        "Authorization": "Bearer <EVAL_TOKEN>"
      }
    }
  }
}