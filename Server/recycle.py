"""인증(본인 확인 후 투입) · 포인트 적립 API.

흐름: 자판기 선택 → 본인 확인(로그인 세션) → 품목·개수 입력 → 서버가 포인트 계산 후 recycle_logs 저장
- user_id는 요청 값이 아니라 로그인 세션에서 가져온다.
- 포인트 계산, 하루 인증 횟수 제한은 모두 서버에서 한다.
- 실제 자판기와 연동하지 않으므로, 투입한 개수만큼 자판기 찬 정도(fill_level)를 올려 시뮬레이션한다.
"""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, StrictInt

from auth import get_current_user
from db import supabase
from points import get_balance

router = APIRouter(prefix="/api/recycle", tags=["recycle"])

# 품목별 1개당 포인트 (화면에서도 /api/recycle/info 로 받아서 사용)
POINTS = {"pet": 10, "can": 15, "glass": 20}
DAILY_LIMIT = 5  # 하루 인증 횟수
MAX_QUANTITY = 100  # 한 번에 넣을 수 있는 최대 개수
FILL_PER_ITEM = 1  # 1개 넣을 때마다 찬 정도 +1%
KST = timezone(timedelta(hours=9))


class RecycleBody(BaseModel):
    bin_id: StrictInt = Field(gt=0)
    item_type: str = Field(max_length=20)
    quantity: StrictInt = Field(gt=0, le=MAX_QUANTITY)


def today_count(user_id: str) -> int:
    """오늘(한국 시간 0시 이후) 인증한 횟수"""
    start = datetime.now(KST).replace(hour=0, minute=0, second=0, microsecond=0)
    res = (
        supabase.table("recycle_logs")
        .select("id", count="exact")
        .eq("user_id", user_id)
        .gte("created_at", start.isoformat())
        .limit(0)
        .execute()
    )
    return res.count or 0


@router.get("/info")
def info(request: Request, response: Response):
    """인증 화면에 필요한 정보: 품목별 포인트, 오늘 인증 횟수"""
    user = get_current_user(request, response)
    return {
        "points": POINTS,
        "max_quantity": MAX_QUANTITY,
        "daily_limit": DAILY_LIMIT,
        "today_count": today_count(user.id),
    }


@router.post("")
def recycle(body: RecycleBody, request: Request, response: Response):
    user = get_current_user(request, response)

    if body.item_type not in POINTS:
        raise HTTPException(400, "지원하지 않는 품목입니다.")

    count = today_count(user.id)
    if count >= DAILY_LIMIT:
        raise HTTPException(400, f"오늘은 더 이상 인증할 수 없습니다. (하루 {DAILY_LIMIT}회)")

    found = supabase.table("bins").select("id, name, fill_level").eq("id", body.bin_id).limit(1).execute().data
    if not found:
        raise HTTPException(404, "존재하지 않는 자판기입니다.")
    bin_row = found[0]
    if bin_row["fill_level"] >= 100:
        raise HTTPException(400, "자판기가 가득 찼습니다. 다른 자판기를 이용해 주세요.")

    points = POINTS[body.item_type] * body.quantity
    supabase.table("recycle_logs").insert(
        {
            "user_id": user.id,
            "bin_id": body.bin_id,
            "item_type": body.item_type,
            "quantity": body.quantity,
            "points": points,
        }
    ).execute()

    # 투입 시뮬레이션: 넣은 만큼 찬 정도 증가 (최대 100)
    new_fill = min(100, bin_row["fill_level"] + body.quantity * FILL_PER_ITEM)
    supabase.table("bins").update({"fill_level": new_fill}).eq("id", body.bin_id).execute()

    return {
        "points_earned": points,
        "balance": get_balance(user.id)["balance"],
        "bin_name": bin_row["name"],
        "fill_level": new_fill,
        "today_count": count + 1,
        "daily_limit": DAILY_LIMIT,
    }
