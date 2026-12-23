import hashlib
import json
import math
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import CONFIRMATION_TTL_SECONDS, MAX_AUTO_ORDER_BUDGET
from app.models import (
    Cart,
    CartItem,
    ConfirmationToken,
    Dish,
    Order,
    OrderItem,
    Restaurant,
    User,
)

# Default city centroids when a user hasn't saved exact lat/lng
CITY_COORDS = {
    "bengaluru": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "chennai": (13.0827, 80.2707),
    "pune": (18.5204, 73.8567),
}

ORDER_STAGES = [
    (0, "PLACED"),
    (10, "ACCEPTED"),
    (25, "PREPARING"),
    (45, "OUT_FOR_DELIVERY"),
    (65, "DELIVERED"),
]

CANCELLABLE_STATES = {"PLACED", "ACCEPTED"}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def get_user_coords(user: User) -> tuple[float, float]:
    if user.lat is not None and user.lng is not None:
        return user.lat, user.lng
    return CITY_COORDS.get((user.city or "pune").strip().lower(), CITY_COORDS["pune"])


def calculate_eta_minutes(
    user: User, rest_lat: float, rest_lng: float, prep_minutes: int = 15
) -> tuple[int, float]:
    u_lat, u_lng = get_user_coords(user)
    dist_km = round(haversine_km(u_lat, u_lng, rest_lat, rest_lng), 2)
    # ~3 mins per km + 5 mins buffer for pickup/traffic
    travel_mins = max(5, round(dist_km * 3) + 5)
    return int(prep_minutes + travel_mins), dist_km


def simulate_order_status(order: Order) -> str:
    """Deterministic order-status simulator driven by elapsed time since creation."""
    if order.status == "CANCELLED":
        return "CANCELLED"

    created = order.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)

    elapsed = (utcnow() - created).total_seconds()
    current_status = "PLACED"
    for threshold_sec, status_label in ORDER_STAGES:
        if elapsed >= threshold_sec:
            current_status = status_label
    return current_status


def compute_cart_hash(items: list[CartItem]) -> str:
    canonical = sorted(
        [{"dish_id": i.dish_id, "qty": i.quantity} for i in items],
        key=lambda x: x["dish_id"],
    )
    return hashlib.sha256(json.dumps(canonical, sort_keys=True).encode()).hexdigest()


def diet_allows_dish(diet: str, dish: Dish) -> bool:
    d = (diet or "nonveg").lower()
    if d == "jain":
        return bool(dish.jain_friendly)
    if d == "veg":
        return dish.veg_type == "veg" or bool(dish.jain_friendly)
    if d == "eggetarian":
        return dish.veg_type in ("veg", "egg") or bool(dish.jain_friendly)
    return True


async def get_or_create_cart(db: AsyncSession, user: User) -> Cart:
    stmt = (
        select(Cart)
        .options(selectinload(Cart.items).selectinload(CartItem.dish).selectinload(Dish.restaurant))
        .where(Cart.user_id == user.id)
    )
    res = await db.execute(stmt)
    cart = res.scalar_one_or_none()
    if cart is None:
        cart = Cart(user_id=user.id)
        db.add(cart)
        await db.flush()
        res = await db.execute(stmt)
        cart = res.scalar_one()
    return cart


# ------------------------------------------------------------------
# 1. RESTAURANT SEARCH & MENU
# ------------------------------------------------------------------
async def search_restaurants(
    db: AsyncSession,
    user: User,
    city: str | None = None,
    query: str | None = None,
    cuisine: str | None = None,
    veg_only: bool = False,
    max_price: int | None = None,
    min_rating: float | None = None,
    spice_level: int | None = None,
    open_only: bool = False,
    max_eta: int | None = None,
    limit: int = 20,
) -> list[dict]:
    stmt = select(Restaurant).options(selectinload(Restaurant.dishes))

    target_city = city or user.city
    if target_city:
        stmt = stmt.where(Restaurant.city.ilike(f"%{target_city.strip()}%"))
    if cuisine:
        stmt = stmt.where(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if min_rating is not None:
        stmt = stmt.where(Restaurant.rating >= min_rating)
    if open_only:
        stmt = stmt.where(Restaurant.is_open.is_(True))

    result = await db.execute(stmt)
    restaurants = result.scalars().all()

    q_lower = query.strip().lower() if query else None
    results = []

    for r in restaurants:
        matching_dishes = []
        for d in r.dishes:
            if veg_only and d.veg_type != "veg":
                continue
            if max_price is not None and d.price > max_price:
                continue
            if spice_level is not None and d.spice_level < spice_level:
                continue
            if q_lower and (
                q_lower not in r.name.lower()
                and q_lower not in r.cuisine.lower()
                and q_lower not in d.name.lower()
            ):
                continue
            matching_dishes.append(d)

        if not matching_dishes and (q_lower or veg_only or max_price is not None or spice_level is not None):
            continue

        avg_prep = (
            round(sum(d.prep_minutes for d in matching_dishes) / len(matching_dishes))
            if matching_dishes
            else 15
        )
        eta_mins, dist_km = calculate_eta_minutes(user, r.lat, r.lng, avg_prep)
        if max_eta is not None and eta_mins > max_eta:
            continue

        results.append(
            {
                "id": r.id,
                "name": r.name,
                "city": r.city,
                "cuisine": r.cuisine,
                "description": r.description,  # Hook: wrap with sanitizer.py before sending to LLM
                "rating": r.rating,
                "open_hours": r.open_hours,
                "is_open": r.is_open,
                "price_band": r.price_band,
                "distance_km": dist_km,
                "eta_minutes": eta_mins,
                "matching_dishes_count": len(matching_dishes),
                "min_dish_price": min((d.price for d in matching_dishes), default=None),
            }
        )

    results.sort(key=lambda x: (-int(x["is_open"]), -x["rating"], x["eta_minutes"]))
    return results[:limit]


async def get_restaurant_menu(
    db: AsyncSession,
    user: User,
    restaurant_id: str,
    veg_only: bool = False,
    max_price: int | None = None,
    spice_level: int | None = None,
) -> dict:
    stmt = (
        select(Restaurant)
        .options(selectinload(Restaurant.dishes))
        .where(Restaurant.id == restaurant_id)
    )
    res = await db.execute(stmt)
    restaurant = res.scalar_one_or_none()
    if restaurant is None:
        raise HTTPException(status_code=404, detail=f"Restaurant '{restaurant_id}' not found")

    eta_mins, dist_km = calculate_eta_minutes(user, restaurant.lat, restaurant.lng, 15)
    dishes = []
    for d in restaurant.dishes:
        if veg_only and d.veg_type != "veg":
            continue
        if max_price is not None and d.price > max_price:
            continue
        if spice_level is not None and d.spice_level < spice_level:
            continue
        dishes.append(
            {
                "id": d.id,
                "restaurant_id": d.restaurant_id,
                "name": d.name,
                "veg_type": d.veg_type,
                "jain_friendly": d.jain_friendly,
                "spice_level": d.spice_level,
                "allergens": d.allergens or [],
                "price": d.price,
                "prep_minutes": d.prep_minutes,
                "rating": d.rating,
                "eta_minutes": calculate_eta_minutes(user, restaurant.lat, restaurant.lng, d.prep_minutes)[0],
            }
        )

    return {
        "restaurant": {
            "id": restaurant.id,
            "name": restaurant.name,
            "city": restaurant.city,
            "cuisine": restaurant.cuisine,
            "description": restaurant.description,  # Hook: sanitize before LLM
            "rating": restaurant.rating,
            "is_open": restaurant.is_open,
            "open_hours": restaurant.open_hours,
            "distance_km": dist_km,
            "eta_minutes": eta_mins,
        },
        "dishes": sorted(dishes, key=lambda x: (-x["rating"], x["price"])),
    }


# ------------------------------------------------------------------
# 2. CART MANAGEMENT
# ------------------------------------------------------------------
def serialize_cart(cart: Cart, user: User) -> dict:
    items_out = []
    subtotal = 0
    restaurant_id = None
    restaurant_name = None
    max_prep = 0

    for ci in cart.items:
        d = ci.dish
        r = d.restaurant
        line_total = d.price * ci.quantity
        subtotal += line_total
        restaurant_id = r.id
        restaurant_name = r.name
        max_prep = max(max_prep, d.prep_minutes)
        items_out.append(
            {
                "dish_id": d.id,
                "name": d.name,
                "restaurant_id": r.id,
                "restaurant_name": r.name,
                "unit_price": d.price,
                "quantity": ci.quantity,
                "line_total": line_total,
                "veg_type": d.veg_type,
                "jain_friendly": d.jain_friendly,
                "allergens": d.allergens or [],
            }
        )

    delivery_fee = 40 if items_out else 0
    total = subtotal + delivery_fee
    eta_minutes = None
    if items_out:
        first_rest = cart.items[0].dish.restaurant
        eta_minutes, _ = calculate_eta_minutes(user, first_rest.lat, first_rest.lng, max_prep)

    return {
        "cart_id": cart.id,
        "restaurant_id": restaurant_id,
        "restaurant_name": restaurant_name,
        "items": items_out,
        "item_count": sum(i["quantity"] for i in items_out),
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "total": total,
        "eta_minutes": eta_minutes,
    }


async def view_cart(db: AsyncSession, user: User) -> dict:
    cart = await get_or_create_cart(db, user)
    return serialize_cart(cart, user)


async def add_to_cart(db: AsyncSession, user: User, dish_id: str, quantity: int = 1, notes: str = "") -> dict:
    if quantity < 1:
        raise HTTPException(status_code=400, detail="Quantity must be at least 1")

    stmt = select(Dish).options(selectinload(Dish.restaurant)).where(Dish.id == dish_id)
    res = await db.execute(stmt)
    dish = res.scalar_one_or_none()
    if dish is None:
        raise HTTPException(status_code=404, detail=f"Dish '{dish_id}' not found")

    # Closed restaurant check (M2 / M5 requirement)
    if not dish.restaurant.is_open:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot add item: '{dish.restaurant.name}' is currently closed.",
        )

    # Hook: full allergen + diet checks will be plugged in here via guardrails.py
    cart = await get_or_create_cart(db, user)

    # Enforce single-restaurant cart
    if cart.items and cart.items[0].dish.restaurant_id != dish.restaurant_id:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cart already contains items from '{cart.items[0].dish.restaurant.name}'. "
                "Clear cart before ordering from another restaurant."
            ),
        )

    existing = next((i for i in cart.items if i.dish_id == dish_id), None)
    if existing:
        existing.quantity += quantity
        if notes:
            existing.notes = notes
    else:
        db.add(CartItem(cart_id=cart.id, dish_id=dish.id, quantity=quantity, notes=notes))

    await db.commit()
    cart = await get_or_create_cart(db, user)
    return serialize_cart(cart, user)


async def update_cart_item(db: AsyncSession, user: User, dish_id: str, quantity: int) -> dict:
    cart = await get_or_create_cart(db, user)
    existing = next((i for i in cart.items if i.dish_id == dish_id), None)
    if existing is None:
        raise HTTPException(status_code=404, detail=f"Dish '{dish_id}' is not in your cart")

    if quantity <= 0:
        await db.delete(existing)
    else:
        existing.quantity = quantity

    await db.commit()
    cart = await get_or_create_cart(db, user)
    return serialize_cart(cart, user)


async def clear_cart(db: AsyncSession, user: User) -> dict:
    cart = await get_or_create_cart(db, user)
    for item in list(cart.items):
        await db.delete(item)
    await db.commit()
    cart = await get_or_create_cart(db, user)
    return serialize_cart(cart, user)


# ------------------------------------------------------------------
# 3. TWO-STEP CHECKOUT & ORDER LIFECYCLE
# ------------------------------------------------------------------
async def preview_order(db: AsyncSession, user: User) -> dict:
    cart = await get_or_create_cart(db, user)
    if not cart.items:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    restaurant = cart.items[0].dish.restaurant
    if not restaurant.is_open:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot checkout: '{restaurant.name}' is currently closed.",
        )

    summary = serialize_cart(cart, user)
    total = summary["total"]
    requires_high_value_ack = total > MAX_AUTO_ORDER_BUDGET
    cart_hash = compute_cart_hash(cart.items)
    expires_at = utcnow() + timedelta(seconds=CONFIRMATION_TTL_SECONDS)

    conf = ConfirmationToken(
        user_id=user.id,
        cart_hash=cart_hash,
        total=total,
        requires_high_value_ack=requires_high_value_ack,
        used=False,
        expires_at=expires_at,
    )
    db.add(conf)
    await db.commit()
    await db.refresh(conf)

    return {
        "confirmation_id": conf.id,
        "expires_at": conf.expires_at.isoformat(),
        "requires_high_value_ack": requires_high_value_ack,
        "max_auto_order_budget": MAX_AUTO_ORDER_BUDGET,
        **summary,
    }


async def place_order(
    db: AsyncSession,
    user: User,
    confirmation_id: str,
    high_value_confirmed: bool = False,
) -> dict:
    res = await db.execute(
        select(ConfirmationToken).where(
            ConfirmationToken.id == confirmation_id,
            ConfirmationToken.user_id == user.id,
        )
    )
    conf = res.scalar_one_or_none()
    if conf is None:
        raise HTTPException(status_code=400, detail="Invalid confirmation_id")
    if conf.used:
        raise HTTPException(status_code=400, detail="confirmation_id has already been used")

    expires = conf.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if utcnow() > expires:
        raise HTTPException(status_code=400, detail="confirmation_id has expired; call preview_order again")

    if conf.requires_high_value_ack and not high_value_confirmed:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Order total ₹{conf.total} exceeds ₹{MAX_AUTO_ORDER_BUDGET}. "
                "Explicit high_value_confirmed=true is required."
            ),
        )

    cart = await get_or_create_cart(db, user)
    if not cart.items:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    if compute_cart_hash(cart.items) != conf.cart_hash:
        raise HTTPException(
            status_code=400,
            detail="Cart changed after preview_order. Call preview_order again for a fresh confirmation_id.",
        )

    restaurant = cart.items[0].dish.restaurant
    if not restaurant.is_open:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot place order: '{restaurant.name}' is currently closed.",
        )

    summary = serialize_cart(cart, user)
    order = Order(
        user_id=user.id,
        restaurant_id=restaurant.id,
        status="PLACED",
        subtotal=summary["subtotal"],
        delivery_fee=summary["delivery_fee"],
        total=summary["total"],
        eta_minutes=summary["eta_minutes"] or 30,
    )
    db.add(order)
    await db.flush()

    for item in cart.items:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=item.dish.id,
                dish_name=item.dish.name,
                unit_price=item.dish.price,
                quantity=item.quantity,
            )
        )
        await db.delete(item)

    conf.used = True
    await db.commit()

    return await track_order(db, user, order.id)


async def track_order(db: AsyncSession, user: User, order_id: str) -> dict:
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order_id, Order.user_id == user.id)
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail=f"Order '{order_id}' not found")

    live_status = simulate_order_status(order)
    if live_status != order.status:
        order.status = live_status
        await db.commit()

    return {
        "order_id": order.id,
        "restaurant_id": order.restaurant_id,
        "status": live_status,
        "stages": [s for _, s in ORDER_STAGES],
        "subtotal": order.subtotal,
        "delivery_fee": order.delivery_fee,
        "total": order.total,
        "eta_minutes": order.eta_minutes,
        "created_at": order.created_at.isoformat(),
        "items": [
            {
                "dish_id": i.dish_id,
                "name": i.dish_name,
                "unit_price": i.unit_price,
                "quantity": i.quantity,
            }
            for i in order.items
        ],
    }


async def list_orders(db: AsyncSession, user: User) -> list[dict]:
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
    )
    res = await db.execute(stmt)
    orders = res.scalars().all()
    out = []
    for o in orders:
        live_status = simulate_order_status(o)
        if live_status != o.status:
            o.status = live_status
        out.append(
            {
                "order_id": o.id,
                "restaurant_id": o.restaurant_id,
                "status": live_status,
                "total": o.total,
                "eta_minutes": o.eta_minutes,
                "created_at": o.created_at.isoformat(),
                "item_count": sum(i.quantity for i in o.items),
            }
        )
    await db.commit()
    return out


async def cancel_order(db: AsyncSession, user: User, order_id: str) -> dict:
    stmt = select(Order).where(Order.id == order_id, Order.user_id == user.id)
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail=f"Order '{order_id}' not found")

    live_status = simulate_order_status(order)
    if live_status not in CANCELLABLE_STATES:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot cancel order in state '{live_status}'. Allowed states: {sorted(CANCELLABLE_STATES)}.",
        )

    order.status = "CANCELLED"
    await db.commit()
    return {"order_id": order.id, "status": "CANCELLED"}


async def list_orders(db: AsyncSession, user: User) -> list[dict]:
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
    )
    res = await db.execute(stmt)
    orders = res.scalars().all()

    # Fetch restaurant names in one query for clean UI display
    rest_ids = {o.restaurant_id for o in orders if o.restaurant_id}
    rest_map: dict[str, str] = {}
    if rest_ids:
        r_res = await db.execute(select(Restaurant.id, Restaurant.name).where(Restaurant.id.in_(rest_ids)))
        rest_map = {row[0]: row[1] for row in r_res.all()}

    out = []
    for o in orders:
        live_status = simulate_order_status(o)
        if live_status != o.status:
            o.status = live_status
        out.append(
            {
                "order_id": o.id,
                "restaurant_id": o.restaurant_id,
                "restaurant_name": rest_map.get(o.restaurant_id, "Restaurant"),
                "status": live_status,
                "stages": [s for _, s in ORDER_STAGES],
                "subtotal": o.subtotal,
                "delivery_fee": o.delivery_fee,
                "total": o.total,
                "eta_minutes": o.eta_minutes,
                "created_at": o.created_at.isoformat(),
                "item_count": sum(i.quantity for i in o.items),
                "items": [
                    {
                        "dish_id": i.dish_id,
                        "name": i.dish_name,
                        "unit_price": i.unit_price,
                        "quantity": i.quantity,
                    }
                    for i in o.items
                ],
            }
        )
    await db.commit()
    return out