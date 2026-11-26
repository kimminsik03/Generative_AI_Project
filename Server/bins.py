"""자판기 API.

- fill_level = 찬 정도(0~100%). 화면에도 그대로 보여준다.
- 거리 계산은 서버에서 한다. (챗봇의 "가까운 자판기 3곳"에서도 find_nearby_bins 재사용)
- 수거 시간은 모든 자판기 공통(시뮬레이션)이라 DB 칸 없이 아래 상수로 둔다.
- 자판기 데이터는 load_bins.py로 넣는다. (팀원이 수집한 인천 58곳)

찬 정도 시뮬레이션 (11/26 변경, 실제 자판기와 연동하지 않음):
  수거(월·수·금·일 오전 10시)하면 비워지고, 다음 수거까지 점점 차오른다. DB에 저장하지 않고 볼 때마다 계산한다.
      찬 정도 = 자판기별 차는 속도(시간당 %) × 지난 수거 후 지난 시간
              + 지난 수거 후 사람들이 넣은 개수 × 1%      (최대 100)
  - 차는 속도는 자판기 id로 정한다 → 새로고침해도 값이 흔들리지 않고, 붐비는 곳·한가한 곳이 생긴다.
  - 넣은 개수는 recycle_logs에서 센다 → 인증하면 바로 반영된다.
  - DB bins.fill_level 칸은 더 이상 쓰지 않는다.
"""

import math
import random
from datetime import datetime, timedelta

from fastapi import APIRouter, Query

from db import supabase
from kst import KST

router = APIRouter(prefix="/api/bins", tags=["bins"])

EARTH_RADIUS_KM = 6371.0

# 수거 시간 (모든 자판기 공통). 화면·챗봇 안내 글자와 계산용 값을 같이 고칠 것
COLLECT_TIME = "월·수·금·일 오전 10시"
COLLECT_WEEKDAYS = (0, 2, 4, 6)  # datetime.weekday(): 월=0, 수=2, 금=4, 일=6
COLLECT_HOUR = 10

# 차는 속도 (시간당 %). 수거 간격이 최대 48시간이라 수거 직전에는 약 38~96%
MIN_FILL_RATE = 0.8
MAX_FILL_RATE = 2.0
FILL_PER_ITEM = 1  # 1개 넣을 때마다 +1%

# 자판기별 운영 정보 (11/26, DB bins 칸: accepts, open_days, open_hour, close_hour, daily_limit)
# - accepts: 받는 품목 (수퍼빈 실제 자료: 대부분 투명 페트만, 4곳은 캔도). load_bins.py가 채움
# - 운영 시간·1인당 하루 개수: 실제 자료에 없어서 load_bins.py가 무작위로 정함
# DB에 칸이 아직 없으면 아래 기본값을 쓴다 (서버가 멈추지 않게)
DEFAULT_ACCEPTS = ["pet", "can"]
DEFAULT_OPEN_DAYS = "everyday"  # "weekdays"(월~금) 또는 "everyday"(매일)
DEFAULT_OPEN_HOUR = 0
DEFAULT_CLOSE_HOUR = 24
DEFAULT_DAILY_LIMIT = 100  # 이 자판기에 1인당 하루 넣을 수 있는 개수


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


def last_collect_time(now: datetime) -> datetime:
    """now 이전의 가장 최근 수거 시각 (한국 시간). 오늘부터 하루씩 거슬러 올라가며 찾는다."""
    for days_ago in range(8):
        day = now - timedelta(days=days_ago)
        collect = day.replace(hour=COLLECT_HOUR, minute=0, second=0, microsecond=0)
        if collect.weekday() in COLLECT_WEEKDAYS and collect <= now:
            return collect
    return now  # 수거 요일이 하나라도 있으면 여기까지 오지 않는다


def next_collect_time(now: datetime) -> datetime:
    """now 이후의 가장 가까운 수거 시각 (한국 시간). 챗봇이 "다음 수거는 내일 오전 10시"처럼 안내할 때 쓴다."""
    for days_later in range(8):
        day = now + timedelta(days=days_later)
        collect = day.replace(hour=COLLECT_HOUR, minute=0, second=0, microsecond=0)
        if collect.weekday() in COLLECT_WEEKDAYS and collect > now:
            return collect
    return now


def fill_rate(bin_id: int) -> float:
    """자판기별 차는 속도 (시간당 %). 같은 id면 항상 같은 값 (id를 씨앗으로 쓰는 난수)"""
    return random.Random(bin_id).uniform(MIN_FILL_RATE, MAX_FILL_RATE)


def add_fill_levels(bins: list[dict]) -> None:
    """bins 각각에 지금 찬 정도(fill_level)를 계산해 넣는다. (DB 값은 쓰지 않음)

    쓰는 곳: 지도 목록, 가까운 자판기(홈·챗봇), 인증(recycle.py, 가득 찼는지 검사)
    """
    now = datetime.now(KST)
    since = last_collect_time(now)
    hours = (now - since).total_seconds() / 3600

    # 지난 수거 이후 넣은 기록 (모든 사용자). 자판기 id → 넣은 개수 합계
    logs = (
        supabase.table("recycle_logs")
        .select("bin_id, quantity")
        .gte("created_at", since.isoformat())
        .execute()
        .data
    )
    inserted = {}
    for log in logs:
        inserted[log["bin_id"]] = inserted.get(log["bin_id"], 0) + log["quantity"]

    for b in bins:
        level = fill_rate(b["id"]) * hours + inserted.get(b["id"], 0) * FILL_PER_ITEM
        b["fill_level"] = min(100, round(level))


def hours_label(b: dict) -> str:
    """운영 시간 문구: "24시간", "매일 10:00~22:00", "평일 09:00~18:00" """
    if b["open_hour"] == 0 and b["close_hour"] == 24:
        hours = "24시간"
    else:
        hours = f"{b['open_hour']:02d}:00~{b['close_hour']:02d}:00"
    if b["open_days"] == "weekdays":
        return f"평일 {hours}"
    return hours if hours == "24시간" else f"매일 {hours}"


def is_open(b: dict, now: datetime) -> bool:
    """지금 운영 중인지 (한국 시간). 평일만 여는 곳은 토·일(weekday 5·6)에 닫힘"""
    if b["open_days"] == "weekdays" and now.weekday() >= 5:
        return False
    return b["open_hour"] <= now.hour < b["close_hour"]


def add_status(bins: list[dict]) -> None:
    """bins 각각에 운영 정보 기본값을 채우고, 운영 시간 문구(hours)와 지금 운영 중인지(open_now)를 붙인다."""
    now = datetime.now(KST)
    for b in bins:
        b["accepts"] = b.get("accepts") or DEFAULT_ACCEPTS
        b["open_days"] = b.get("open_days") or DEFAULT_OPEN_DAYS
        b["open_hour"] = b.get("open_hour", DEFAULT_OPEN_HOUR)
        b["close_hour"] = b.get("close_hour", DEFAULT_CLOSE_HOUR)
        b["daily_limit"] = b.get("daily_limit") or DEFAULT_DAILY_LIMIT
        b["hours"] = hours_label(b)
        b["open_now"] = is_open(b, now)


def all_bins() -> list[dict]:
    """자판기 전체 (id 순) + 지금 찬 정도 + 운영 정보. address 등 DB 칸이 있으면 같이 온다."""
    bins = supabase.table("bins").select("*").order("id").execute().data
    add_fill_levels(bins)
    add_status(bins)
    return bins


def find_nearby_bins(lat: float | None, lng: float | None, limit: int) -> list[dict]:
    """가까운 자판기 limit개. 위치를 모르면 거리 없이 id 순서로 돌려준다.

    쓰는 곳: 홈 화면 GET /api/bins/nearby (아래 nearby()), 챗봇 function calling (chat.py의 get_nearby_bins)
    """
    # DB의 bins 테이블에서 자판기 전체를 가져오고 찬 정도를 계산해 붙인다 (id 순서)
    bins = all_bins()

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


@router.get("")
def list_bins():
    """지도용 자판기 전체 목록 (찬 정도 계산 포함)"""
    return {"bins": all_bins()}


@router.get("/nearby")
def nearby(
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    limit: int = Query(3, ge=1, le=10),
):
    return {"bins": find_nearby_bins(lat, lng, limit)}
