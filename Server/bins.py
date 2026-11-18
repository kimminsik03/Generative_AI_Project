"""자판기 API.

- fill_level = 찬 정도(0~100%). 화면에도 그대로 보여준다.
- 거리 계산은 서버에서 한다. (챗봇의 "가까운 자판기 3곳"에서도 find_nearby_bins 재사용)
"""

import math

from fastapi import APIRouter, Query

from db import supabase

router = APIRouter(prefix="/api/bins", tags=["bins"])

EARTH_RADIUS_KM = 6371.0


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """두 좌표 사이의 직선 거리(km). 하버사인 공식."""
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def find_nearby_bins(lat: float | None, lng: float | None, limit: int) -> list[dict]:
    """가까운 자판기 limit개. 위치를 모르면 거리 없이 id 순서로 돌려준다."""
    bins = supabase.table("bins").select("id, name, lat, lng, fill_level").order("id").execute().data

    if lat is None or lng is None:
        for b in bins:
            b["distance_km"] = None
        return bins[:limit]

    for b in bins:
        b["distance_km"] = round(distance_km(lat, lng, b["lat"], b["lng"]), 2)
    bins.sort(key=lambda b: b["distance_km"])
    return bins[:limit]


@router.get("/nearby")
def nearby(
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    limit: int = Query(3, ge=1, le=10),
):
    return {"bins": find_nearby_bins(lat, lng, limit)}
