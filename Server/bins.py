"""자판기 API.

- fill_level = 찬 정도(0~100%). 화면에도 그대로 보여준다.
- 거리 계산은 서버에서 한다. (챗봇의 "가까운 자판기 3곳"에서도 find_nearby_bins 재사용)
- 수거 시간은 모든 자판기 공통(시뮬레이션)이라 DB 칸 없이 아래 상수로 둔다.
"""

import math

from fastapi import APIRouter, Query

from db import supabase

router = APIRouter(prefix="/api/bins", tags=["bins"])

EARTH_RADIUS_KM = 6371.0

# 수거 시간 (모든 자판기 공통)
COLLECT_TIME = "월·수·금·일 오전 10시"


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """두 좌표 사이의 직선 거리(km). 하버사인 공식.

    지구가 둥글어서 평면의 직선 거리 공식 대신 구(공) 위의 거리 공식을 쓴다.
    공식 자체는 몰라도 된다: "두 좌표(위도·경도) → 거리(km)" 계산기라고 보면 된다.
    """
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def find_nearby_bins(lat: float | None, lng: float | None, limit: int) -> list[dict]:
    """가까운 자판기 limit개. 위치를 모르면 거리 없이 id 순서로 돌려준다.

    쓰는 곳: 홈 화면 GET /api/bins/nearby (아래 nearby()), 챗봇 function calling (chat.py의 get_nearby_bins)
    """
    # DB의 bins 테이블에서 자판기 전체를 가져온다 (id 순서)
    bins = supabase.table("bins").select("id, name, lat, lng, fill_level").order("id").execute().data

    # 위치를 모르면(권한 거부 등) 거리 없이 앞에서 limit개
    if lat is None or lng is None:
        for b in bins:
            b["distance_km"] = None
        return bins[:limit]

    # 위치를 알면: 자판기마다 내 위치에서의 거리(km, 소수 둘째 자리)를 계산해 붙이고
    for b in bins:
        b["distance_km"] = round(distance_km(lat, lng, b["lat"], b["lng"]), 2)
    # 가까운 순으로 정렬 (key: 정렬 기준 = 각 자판기의 distance_km)
    bins.sort(key=lambda b: b["distance_km"])
    # 앞에서 limit개 (= 가장 가까운 limit곳)
    return bins[:limit]


@router.get("/nearby")
def nearby(
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    limit: int = Query(3, ge=1, le=10),
):
    return {"bins": find_nearby_bins(lat, lng, limit)}
