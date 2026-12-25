from typing import Any

from fastapi import HTTPException
from mcp.server.mcpserver import Context, MCPServer
from sqlalchemy import delete, select

from app.db import AsyncSessionLocal
from app.models import ApiToken, Cart, CartItem, User
from app.services import commerce_service
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings

from mcp.server.mcpserver import MCPServer
from mcp.server.transport_security import TransportSecuritySettings

mcp = MCPServer(
    "Twiggy Genie",
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=[
            "twiggy-genie-aiopen.onrender.com",
            "twiggy-genie-aiopen.onrender.com:*",
            "localhost:*",
            "127.0.0.1:*",
        ],
    ),
)
# Create stateless Streamable HTTP MCP server mounted at /mcp
# mcp = MCPServer("Twiggy Genie")

async def _get_authenticated_user(ctx: Context) -> User:
    """Extract Authorization: Bearer <token> from the MCP HTTP request and load the User."""
    request = None
    try:
        request = ctx.request_context.request
    except Exception:
        pass

    if request is None:
        raise PermissionError("Missing HTTP request context for MCP authentication")

    auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise PermissionError("Missing or invalid Authorization: Bearer <token> header")

    raw_token = auth_header.replace("Bearer ", "", 1).strip()
    if not raw_token:
        raise PermissionError("Empty Bearer token")

    async with AsyncSessionLocal() as db:
        stmt = (
            select(User)
            .join(ApiToken, ApiToken.user_id == User.id)
            .where(ApiToken.token == raw_token)
        )
        res = await db.execute(stmt)
        user = res.scalar_one_or_none()
        if user is None:
            raise PermissionError("Invalid or expired Bearer token")
        return user


def _format_error(exc: Exception) -> dict[str, Any]:
    if isinstance(exc, HTTPException):
        return {"ok": False, "status_code": exc.status_code, "error": exc.detail}
    return {"ok": False, "error": str(exc)}


@mcp.tool()
async def search_restaurants(
    ctx: Context,
    city: str | None = None,
    query: str | None = None,
    cuisine: str | None = None,
    veg_only: bool = False,
    max_price: int | None = None,
    min_rating: float | None = None,
    spice_level: int | None = None,
    open_only: bool = False,
    max_eta: int | None = None,
    limit: int = 10,
) -> dict[str, Any]:
    """Search restaurants with filters (cuisine, veg, price, rating, spice level, open status, ETA)."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            results = await commerce_service.search_restaurants(
                db=db,
                user=user,
                city=city,
                query=query,
                cuisine=cuisine,
                veg_only=veg_only,
                max_price=max_price,
                min_rating=min_rating,
                spice_level=spice_level,
                open_only=open_only,
                max_eta=max_eta,
                limit=max(1, min(limit, 50)),
            )
        return {"ok": True, "count": len(results), "restaurants": results}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def get_menu(
    ctx: Context,
    restaurant_id: str,
    veg_only: bool = False,
    max_price: int | None = None,
    spice_level: int | None = None,
) -> dict[str, Any]:
    """Fetch a restaurant's menu with optional veg, max_price, and spice_level filters."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            data = await commerce_service.get_restaurant_menu(
                db=db,
                user=user,
                restaurant_id=restaurant_id,
                veg_only=veg_only,
                max_price=max_price,
                spice_level=spice_level,
            )
        return {"ok": True, **data}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def add_to_cart(
    ctx: Context,
    dish_id: str,
    quantity: int = 1,
    notes: str = "",
) -> dict[str, Any]:
    """Add a dish to the authenticated user's cart. Enforces diet, allergen, and closed-restaurant guardrails."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            cart = await commerce_service.add_to_cart(
                db=db,
                user=user,
                dish_id=dish_id,
                quantity=quantity,
                notes=notes,
            )
        return {"ok": True, "cart": cart}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def view_cart(ctx: Context) -> dict[str, Any]:
    """View the authenticated user's current cart, subtotal, delivery fee, total, and ETA."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            cart = await commerce_service.view_cart(db=db, user=user)
        return {"ok": True, "cart": cart}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def preview_order(ctx: Context) -> dict[str, Any]:
    """Lock the current cart and generate a short-lived confirmation_id required by place_order."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            preview = await commerce_service.preview_order(db=db, user=user)
        return {"ok": True, **preview}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def place_order(
    ctx: Context,
    confirmation_id: str,
    high_value_confirmed: bool = False,
) -> dict[str, Any]:
    """Place an order using a valid, unexpired confirmation_id returned by preview_order."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            order = await commerce_service.place_order(
                db=db,
                user=user,
                confirmation_id=confirmation_id,
                high_value_confirmed=high_value_confirmed,
            )
        return {"ok": True, "order": order}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def track_order(ctx: Context, order_id: str) -> dict[str, Any]:
    """Track the live status and items of an order belonging to the authenticated user."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            order = await commerce_service.track_order(db=db, user=user, order_id=order_id)
        return {"ok": True, "order": order}
    except Exception as e:
        return _format_error(e)


@mcp.tool()
async def cancel_order(ctx: Context, order_id: str) -> dict[str, Any]:
    """Cancel an order if it is still in an early cancellable state (PLACED or ACCEPTED)."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            result = await commerce_service.cancel_order(db=db, user=user, order_id=order_id)
        return {"ok": True, **result}
    except Exception as e:
        return _format_error(e)

@mcp.tool()
async def remove_from_cart(ctx: Context, dish_id: str) -> dict[str, Any]:
    """Remove a dish from the authenticated user's cart (or pass 'ALL' to clear the cart)."""
    try:
        user = await _get_authenticated_user(ctx)
        async with AsyncSessionLocal() as db:
            res = await db.execute(select(Cart).where(Cart.user_id == user.id))
            cart = res.scalar_one_or_none()
            if cart is None:
                return {"ok": True, "message": "Cart is already empty."}

            if dish_id.upper() == "ALL":
                await db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
                await db.commit()
                return {"ok": True, "message": "Cart cleared."}

            del_res = await db.execute(
                delete(CartItem).where(
                    CartItem.cart_id == cart.id,
                    CartItem.dish_id == dish_id,
                )
            )
            await db.commit()
            if del_res.rowcount == 0:
                return {"ok": False, "error": f"Dish {dish_id} not found in cart."}
            return {"ok": True, "removed_dish_id": dish_id}
    except Exception as e:
        return _format_error(e)