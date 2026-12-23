from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.models import Order, Restaurant
from app.services.commerce_service import ORDER_STAGES

router = APIRouter(prefix="/api/hotel", tags=["Hotel Partner Portal"])

ALLOWED_STATUSES = [stage for _, stage in ORDER_STAGES]


class UpdateOrderStatusRequest(BaseModel):
    status: str  # ACCEPTED | PREPARING | OUT_FOR_DELIVERY | DELIVERED | CANCELLED


@router.get("/restaurants")
async def list_hotel_restaurants(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Restaurant).order_by(Restaurant.id))
    rows = res.scalars().all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "city": r.city,
            "cuisine": r.cuisine,
            "is_open": r.is_open,
        }
        for r in rows
    ]


@router.get("/orders")
async def list_hotel_orders(
    restaurant_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .order_by(Order.created_at.desc())
    )
    if restaurant_id:
        stmt = stmt.where(Order.restaurant_id == restaurant_id)

    res = await db.execute(stmt)
    orders = res.scalars().all()

    rest_ids = {o.restaurant_id for o in orders if o.restaurant_id}
    rest_map: dict[str, str] = {}
    if rest_ids:
        r_res = await db.execute(
            select(Restaurant.id, Restaurant.name).where(Restaurant.id.in_(rest_ids))
        )
        rest_map = {row[0]: row[1] for row in r_res.all()}

    return [
        {
            "order_id": o.id,
            "restaurant_id": o.restaurant_id,
            "restaurant_name": rest_map.get(o.restaurant_id, "Restaurant"),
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
    db: AsyncSession = Depends(get_db),
):
    new_status = payload.status.strip().upper()
    if new_status not in (*ALLOWED_STATUSES, "CANCELLED"):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status '{new_status}'. Allowed: {ALLOWED_STATUSES + ['CANCELLED']}",
        )

    res = await db.execute(select(Order).where(Order.id == order_id))
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail=f"Order '{order_id}' not found")

    order.status = new_status
    await db.commit()
    return {"order_id": order.id, "status": order.status}