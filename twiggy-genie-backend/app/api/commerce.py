from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.db import get_db
from app.models import User
from app.services import commerce_service

router = APIRouter(prefix="/api", tags=["Commerce"])


class AddToCartRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)
    notes: str = ""


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str
    high_value_confirmed: bool = False


@router.get("/restaurants")
async def search_restaurants(
    city: str | None = None,
    query: str | None = None,
    cuisine: str | None = None,
    veg_only: bool = False,
    max_price: int | None = None,
    min_rating: float | None = None,
    spice_level: int | None = Query(default=None, ge=1, le=5),
    open_only: bool = False,
    max_eta: int | None = None,
    limit: int = Query(default=20, ge=1, le=120),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.search_restaurants(
        db=db,
        user=current_user,
        city=city,
        query=query,
        cuisine=cuisine,
        veg_only=veg_only,
        max_price=max_price,
        min_rating=min_rating,
        spice_level=spice_level,
        open_only=open_only,
        max_eta=max_eta,
        limit=limit,
    )


@router.get("/restaurants/{restaurant_id}/menu")
async def get_menu(
    restaurant_id: str,
    veg_only: bool = False,
    max_price: int | None = None,
    spice_level: int | None = Query(default=None, ge=1, le=5),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.get_restaurant_menu(
        db=db,
        user=current_user,
        restaurant_id=restaurant_id,
        veg_only=veg_only,
        max_price=max_price,
        spice_level=spice_level,
    )


@router.get("/cart")
async def view_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.view_cart(db, current_user)


@router.post("/cart/items")
async def add_to_cart(
    payload: AddToCartRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.add_to_cart(
        db=db,
        user=current_user,
        dish_id=payload.dish_id,
        quantity=payload.quantity,
        notes=payload.notes,
    )


@router.put("/cart/items/{dish_id}")
async def update_cart_item(
    dish_id: str,
    payload: UpdateCartItemRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.update_cart_item(
        db=db,
        user=current_user,
        dish_id=dish_id,
        quantity=payload.quantity,
    )


@router.delete("/cart")
async def clear_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.clear_cart(db, current_user)


@router.post("/orders/preview")
async def preview_order(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.preview_order(db, current_user)


@router.post("/orders/place")
async def place_order(
    payload: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.place_order(
        db=db,
        user=current_user,
        confirmation_id=payload.confirmation_id,
        high_value_confirmed=payload.high_value_confirmed,
    )


@router.get("/orders")
async def list_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.list_orders(db, current_user)


@router.get("/orders/{order_id}")
async def track_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.track_order(db, current_user, order_id)


@router.post("/orders/{order_id}/cancel")
async def cancel_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await commerce_service.cancel_order(db, current_user, order_id)