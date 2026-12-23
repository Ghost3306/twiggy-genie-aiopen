import hmac
import hashlib
import base64
import json
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import SECRET_KEY
from app.db import get_db
from app.models import Order, Restaurant
from app.services.commerce_service import ORDER_STAGES

router = APIRouter(prefix="/api/hotel", tags=["Hotel Partner Portal"])

ALLOWED_STATUSES = [stage for _, stage in ORDER_STAGES]
HOTEL_PASSWORD = "root"


class HotelLoginRequest(BaseModel):
    username: str  # Restaurant name (e.g. "Chaat Hub 1")
    password: str  # "root"


class UpdateOrderStatusRequest(BaseModel):
    status: str  # ACCEPTED | PREPARING | OUT_FOR_DELIVERY | DELIVERED | CANCELLED


def _sign_hotel_token(restaurant_id: str) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"rid": restaurant_id}).encode()).decode()
    sig = hmac.new(SECRET_KEY.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"htl_{payload}.{sig}"


def _verify_hotel_token(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer htl_"):
        raise HTTPException(status_code=401, detail="Hotel authentication required")
    raw = authorization.replace("Bearer htl_", "", 1)
    if "." not in raw:
        raise HTTPException(status_code=401, detail="Invalid hotel token")
    payload, sig = raw.rsplit(".", 1)
    expected = hmac.new(SECRET_KEY.encode(), payload.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=401, detail="Invalid hotel token signature")
    try:
        data = json.loads(base64.urlsafe_b64decode(payload.encode()).decode())
        return data["rid"]
    except Exception:
        raise HTTPException(status_code=401, detail="Malformed hotel token")


async def get_current_hotel(
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> Restaurant:
    restaurant_id = _verify_hotel_token(authorization)
    res = await db.execute(select(Restaurant).where(Restaurant.id == restaurant_id))
    restaurant = res.scalar_one_or_none()
    if restaurant is None:
        raise HTTPException(status_code=401, detail="Hotel not found")
    return restaurant


@router.get("/restaurants")
async def list_hotel_restaurants(db: AsyncSession = Depends(get_db)):
    """Public list so the login screen can show autocomplete/suggestions of hotel names."""
    res = await db.execute(select(Restaurant).order_by(Restaurant.name))
    rows = res.scalars().all()
    return [{"id": r.id, "name": r.name, "city": r.city} for r in rows]


@router.post("/login")
async def hotel_login(payload: HotelLoginRequest, db: AsyncSession = Depends(get_db)):
    username = payload.username.strip()
    if payload.password != HOTEL_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid password")

    res = await db.execute(
        select(Restaurant).where(func.lower(Restaurant.name) == username.lower())
    )
    restaurant = res.scalar_one_or_none()
    if restaurant is None:
        raise HTTPException(
            status_code=401,
            detail=f"Hotel '{username}' not found. Use the exact restaurant name.",
        )

    token = _sign_hotel_token(restaurant.id)
    return {
        "token": token,
        "hotel": {
            "id": restaurant.id,
            "name": restaurant.name,
            "city": restaurant.city,
            "cuisine": restaurant.cuisine,
            "is_open": restaurant.is_open,
        },
    }


@router.get("/me")
async def hotel_me(hotel: Restaurant = Depends(get_current_hotel)):
    return {
        "id": hotel.id,
        "name": hotel.name,
        "city": hotel.city,
        "cuisine": hotel.cuisine,
        "is_open": hotel.is_open,
    }


@router.get("/orders")
async def list_hotel_orders(
    hotel: Restaurant = Depends(get_current_hotel),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.restaurant_id == hotel.id)
        .order_by(Order.created_at.desc())
    )
    res = await db.execute(stmt)
    orders = res.scalars().all()

    return [
        {
            "order_id": o.id,
            "restaurant_id": o.restaurant_id,
            "restaurant_name": hotel.name,
            "status": o.status,
            "stages": ALLOWED_STATUSES,
            "total": o.total,
            "eta_minutes": o.eta_minutes,
            "created_at": o.created_at.isoformat(),
            "items": [
                {
                    "dish_id": i.dish_id,
                    "name": i.dish_name,
                    "quantity": i.quantity,
                    "unit_price": i.unit_price,
                }
                for i in o.items
            ],
        }
        for o in orders
    ]


@router.patch("/orders/{order_id}/status")
async def update_order_status(
    order_id: str,
    payload: UpdateOrderStatusRequest,
    hotel: Restaurant = Depends(get_current_hotel),
    db: AsyncSession = Depends(get_db),
):
    new_status = payload.status.strip().upper()
    if new_status not in (*ALLOWED_STATUSES, "CANCELLED"):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status '{new_status}'. Allowed: {ALLOWED_STATUSES + ['CANCELLED']}",
        )

    res = await db.execute(
        select(Order).where(Order.id == order_id, Order.restaurant_id == hotel.id)
    )
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(
            status_code=404,
            detail=f"Order '{order_id}' not found for {hotel.name}",
        )

    order.status = new_status
    await db.commit()
    return {"order_id": order.id, "status": order.status}