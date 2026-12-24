# Twiggy Genie — MCP-Powered Food Ordering & AI Agent

**Twiggy Genie** exposes a food delivery commerce backend over the **Model Context Protocol (MCP)** using Streamable HTTP, allowing any MCP-compatible assistant (Claude Desktop, Cursor, MCP Inspector) or **Genie** (Twiggy's built-in streaming web agent) to search menus, manage carts, and place safe, guardrail-enforced orders.

---

## Architecture Overview

- **Twiggy Commerce API (`backend/`)**: FastAPI + async SQLAlchemy (SQLite for local dev, PostgreSQL for production). Handles user auth, dietary/allergen profiles, restaurant search with distance-based ETA, cart management, confirmation tokens, and a background order-status simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Twiggy MCP Server (`/mcp`)**: Remote MCP server built with the official MCP Python SDK using **Streamable HTTP** transport and per-user Bearer token authentication.
- **Genie Web App (`frontend/`)**: React + Vite + Tailwind UI featuring streaming chat replies, collapsible tool-call traces, a live cart panel, and order tracking.
- **Evals (`evals/`)**: End-to-end evaluation harness running the dataset's sample intents against the live MCP/agent flow.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design details (confirmation token lifecycle, hard guardrails, prompt-injection defense, and ask-vs-act logic).

---

## Project Structure

```text
twiggy-genie/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + mounts /mcp (Streamable HTTP)
│   │   ├── config.py            # Environment config & policy constants
│   │   ├── db.py                # Async database engine & session
│   │   ├── models.py            # ORM models (User, Restaurant, Dish, Cart, Order, ConfirmationToken)
│   │   ├── auth.py              # Auth & per-user Bearer token verification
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
├── frontend/                    # React + Vite + Tailwind web app
├── evals/
│   └── run_evals.py             # End-to-end intent evaluation script
├── tests/                       # Unit & integration tests
├── ARCHITECTURE.md
└── README.md


---

## Eval Harness & MCP Connection

### 1. Create an isolated eval user token
```bash
curl -X POST [http://127.0.0.1:8000/api/eval/token](http://127.0.0.1:8000/api/eval/token) \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Pune", "budget": 1000}'

{
  "mcpServers": {
    "twiggy-genie": {
      "url": "[http://127.0.0.1:8000/mcp](http://127.0.0.1:8000/mcp)",
      "headers": {
        "Authorization": "Bearer <EVAL_TOKEN>"
      }
    }
  }
}