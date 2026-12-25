# Twiggy Genie — Architecture

## 1. System Diagram

```text
+-----------------------------------+       +--------------------------------------+
|  External MCP Clients             |       |  Web Frontend (Vercel)               |
|  (Claude Desktop / Cursor / Eval) |       |  React + Vite + Tailwind             |
+-----------------+-----------------+       |  - Customer App (HomePage / AuthPage)|
                  |                         |  - Hotel Dashboard (/#/hotel)        |
                  | Streamable HTTP         +-----------------+--------------------+
                  | Bearer <EVAL_TOKEN>                       | HTTPS (REST / SSE)
                  v                                           | JWT / Hotel Token
+-------------------------------------------------------------+--------------------+
|                     FastAPI Backend (Render)                                     |
|                                                                                  |
|  +---------------------------+        +---------------------------------------+  |
|  |  REST & SSE API (/api/*)  |        |  MCP Server (/mcp, mcp-2.4.1)         |  |
|  |  - /api/auth              |        |  - streamable_http_app                |  |
|  |  - /api/commerce          |------->|  - TransportSecuritySettings          |  |
|  |  - /api/chat (Genie SSE)  |        |  - 8 typed MCP tools                  |  |
|  |  - /api/eval/token        |        +-------------------+-------------------+  |
|  |  - /api/hotel/*           |                            |                      |
|  +-------------+-------------+                            v                      |
|                |                     +----------------------------------------+  |
|                +-------------------->|  Guardrails & Sanitizer                |  |
|                                      |  - Diet, allergen, budget, open checks |  |
|                                      |  - Prompt-injection neutralization     |  |
|                                      +--------------------+-------------------+  |
|                                                           |                      |
|                                                           v                      |
|                                      +----------------------------------------+  |
|                                      |  Async SQLAlchemy ORM + Simulator      |  |
|                                      |  (SQLite locally / PostgreSQL in prod) |  |
|                                      +----------------------------------------+  |
+----------------------------------------------------------------------------------+
```

---

## 2. Data Model

Core entities managed via async SQLAlchemy in `twiggy-genie-backend/app/models.py`:

| Model | Key Fields | Purpose |
| :--- | :--- | :--- |
| **User** | `id`, `name`, `email`, `password_hash`, `city`, `address`, `diet`, `allergens`, `default_budget` | Customer identity and dietary/safety profile used by guardrails |
| **Restaurant** | `id`, `name`, `city`, `cuisine`, `rating`, `is_open`, `eta_minutes` | Partner venue metadata (120 seeded restaurants) and hotel login identity |
| **Dish** | `id`, `restaurant_id`, `name`, `price`, `diet_tag`, `allergens`, `description` | Menu items (3,000 seeded dishes) sanitized before entering LLM context |
| **Cart / CartItem** | `id`, `user_id`, `dish_id`, `quantity` | Per-user active cart state |
| **ConfirmationToken** | `token`, `user_id`, `cart_snapshot`, `total`, `expires_at`, `used` | Short-lived, single-use token required before placing an order |
| **Order** | `order_id`, `user_id`, `restaurant_id`, `items`, `total`, `eta_minutes`, `status` | Order lifecycle: `PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` (or `CANCELLED`) |

---

## 3. Core Safety & Agent Flows

* **Hard Guardrails (`guardrails.py`):** Dietary restrictions (`veg`, `jain`, `eggetarian`, `nonveg`), allergen exclusions, restaurant open status, and budget limits are enforced in Python on the backend rather than relying only on LLM prompting.
* **Confirmation Token Lifecycle:** The agent cannot directly charge/place an order in one step. It prepares a cart summary and issues a `ConfirmationToken`; order placement only succeeds when a valid, unexpired, unused token is presented.
* **Prompt-Injection Defense (`sanitizer.py`):** Untrusted menu text and descriptions are sanitized before being returned to MCP clients or the Genie streaming agent.

---

## 4. Key Trade-offs

| Decision | Trade-off | Rationale |
| :--- | :--- | :--- |
| **Hash-based & state routing (`/#/hotel`) in `App.jsx`** | Slightly less clean URL than `/hotel` | Eliminates Vercel static-hosting `404 NOT_FOUND` issues without extra server rewrite config and lets users switch cleanly between Customer and Hotel views. |
| **Mounted Streamable HTTP MCP (`/mcp`) on FastAPI** | Requires explicit `TransportSecuritySettings` for hosted domains on Render | Single deployable backend service with shared auth, DB pool, and easy connection from Claude Desktop, Cursor, or eval scripts. |
| **Separate Auth Flows (Customer JWT vs. Hotel Token)** | Two token helpers in `api.js` | Clean separation of permissions so customer sessions cannot access partner kitchen order updates and vice versa. |
| **SQLite (local) / PostgreSQL (production)** | Minor dialect considerations | Zero-setup local development and testing, with async scalability and persistence in production. |
| **Polling (`6s`) in `HotelDashboard.jsx`** | Slight delay and extra HTTP requests compared to WebSockets | Simple, resilient under Render free-tier spin-down/proxy behavior; WebSockets are planned as a next step. |