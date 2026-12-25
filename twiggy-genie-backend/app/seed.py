import asyncio
import json
import sys
import zipfile
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.db import AsyncSessionLocal, init_db
from app.models import Dish, Restaurant

# Default local zip path (inside twiggy-genie-backend/)
DEFAULT_ZIP = Path("twiggy_genie_v1.zip")


def load_json_from_zip(zip_path: Path) -> tuple[list[dict], list[dict]]:
    if not zip_path.exists():
        raise FileNotFoundError(
            f"Local zip not found: {zip_path.resolve()}\n"
            f"Download it once and place it there, or pass the path:\n"
            f"  python -m app.seed path\\to\\twiggy_genie_v1.zip"
        )

    print(f"Reading local zip: {zip_path.resolve()} ...", flush=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        restaurants = json.loads(
            zf.read("twiggy_genie_v1/restaurants.json").decode("utf-8")
        )
        dishes = json.loads(
            zf.read("twiggy_genie_v1/dishes.json").decode("utf-8")
        )
    return restaurants, dishes


def load_json_from_dir(data_dir: Path) -> tuple[list[dict], list[dict]]:
    print(f"Reading local folder: {data_dir.resolve()} ...", flush=True)
    restaurants = json.loads((data_dir / "restaurants.json").read_text(encoding="utf-8"))
    dishes = json.loads((data_dir / "dishes.json").read_text(encoding="utf-8"))
    return restaurants, dishes


async def seed(source: str | None = None) -> None:
    print("Initializing database tables...", flush=True)
    await init_db()

    if source is not None:
        target = Path(source)
        if target.is_dir():
            restaurants_raw, dishes_raw = load_json_from_dir(target)
        else:
            restaurants_raw, dishes_raw = load_json_from_zip(target)
    elif Path("data/twiggy_genie_v1/restaurants.json").exists():
        restaurants_raw, dishes_raw = load_json_from_dir(Path("data/twiggy_genie_v1"))
    else:
        restaurants_raw, dishes_raw = load_json_from_zip(DEFAULT_ZIP)

    print(
        f"Parsed {len(restaurants_raw)} restaurants and {len(dishes_raw)} dishes.",
        flush=True,
    )

    restaurant_rows = [
        {
            "id": r["id"],
            "name": r["name"],
            "city": r["city"],
            "cuisine": r["cuisine"],
            "description": r.get("description", ""),  # kept raw so sanitizer.py handles injections
            "lat": float(r["lat"]),
            "lng": float(r["lng"]),
            "rating": float(r["rating"]),
            "open_hours": r.get("open_hours", "10:00-23:00"),
            "is_open": bool(r.get("is_open", True)),
            "price_band": int(r.get("price_band", 2)),
        }
        for r in restaurants_raw
    ]

    dish_rows = [
        {
            "id": d["id"],
            "restaurant_id": d["restaurant_id"],
            "name": d["name"],
            "veg_type": d["veg_type"],
            "jain_friendly": bool(d.get("jain_friendly", False)),
            "spice_level": int(d.get("spice_level", 1)),
            "allergens": [a.strip().lower() for a in d.get("allergens", []) if a],
            "price": int(d["price"]),
            "prep_minutes": int(d["prep_minutes"]),
            "rating": float(d.get("rating", 4.0)),
        }
        for d in dishes_raw
    ]

    async with AsyncSessionLocal() as session:
        # Bulk upsert restaurants
        r_stmt = pg_insert(Restaurant).values(restaurant_rows)
        r_stmt = r_stmt.on_conflict_do_update(
            index_elements=["id"],
            set_={
                col: r_stmt.excluded[col]
                for col in restaurant_rows[0]
                if col != "id"
            },
        )
        await session.execute(r_stmt)
        print(f"Upserted {len(restaurant_rows)} restaurants.", flush=True)

        # Bulk upsert dishes in chunks of 500
        chunk_size = 500
        for i in range(0, len(dish_rows), chunk_size):
            chunk = dish_rows[i : i + chunk_size]
            d_stmt = pg_insert(Dish).values(chunk)
            d_stmt = d_stmt.on_conflict_do_update(
                index_elements=["id"],
                set_={
                    col: d_stmt.excluded[col]
                    for col in chunk[0]
                    if col != "id"
                },
            )
            await session.execute(d_stmt)
            print(
                f"Upserted dishes: {min(i + chunk_size, len(dish_rows))}/{len(dish_rows)}",
                flush=True,
            )

        await session.commit()

        r_count = await session.scalar(select(func.count(Restaurant.id)))
        d_count = await session.scalar(select(func.count(Dish.id)))
        print(f"Seed complete! Restaurants: {r_count} | Dishes: {d_count}", flush=True)


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else None
    asyncio.run(seed(arg))