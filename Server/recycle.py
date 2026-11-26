"""인증(본인 확인 후 투입) · 포인트 적립 API.

흐름: 자판기 선택 → 본인 확인(로그인 세션) → 품목·개수 입력 → 서버가 포인트 계산 후 recycle_logs 저장
- user_id는 요청 값이 아니라 로그인 세션에서 가져온다.
- 포인트 계산, 하루 인증 횟수 제한은 모두 서버에서 한다.
- 실제 자판기와 연동하지 않는다. 찬 정도는 bins.py가 수거 시간·넣은 기록으로 계산한다.
  (여기서 recycle_logs에 저장하면 다음 계산부터 넣은 개수만큼 올라간다)
"""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, StrictInt

from auth import get_current_user
from bins import FILL_PER_ITEM, add_fill_levels, add_status
from db import supabase
from kst import today_start
from points import get_balance

router = APIRouter(prefix="/api/recycle", tags=["recycle"])

# 품목별 1개당 포인트 (화면에서도 /api/recycle/info 로 받아서 사용)
# 11/26: 유리병은 실제 자판기에 넣기 어려워 제외 → 페트병·캔만. 여기 없는 품목은 400으로 거부
POINTS = {"pet": 10, "can": 15}
ITEM_NAMES = {"pet": "페트병", "can": "캔"}  # 안내 문구용 한글 이름 (화면 format.ts의 ITEM_LABELS와 같게)
DAILY_LIMIT = 5  # 하루 인증 횟수
MAX_QUANTITY = 100  # 한 번에 넣을 수 있는 최대 개수


class RecycleBody(BaseModel):
    bin_id: StrictInt = Field(gt=0)
    item_type: str = Field(max_length=20)
    quantity: StrictInt = Field(gt=0, le=MAX_QUANTITY)


def today_count(user_id: str) -> int:
    """오늘(한국 시간 0시 이후) 인증한 횟수"""
    res = (
        supabase.table("recycle_logs")
        .select("id", count="exact")
        .eq("user_id", user_id)
        .gte("created_at", today_start())
        .limit(0)
        .execute()
    )
    return res.count or 0


def with_eul(word: str) -> str:
    """받침이 있으면 "을", 없으면 "를"을 붙인다. 예: 캔을, 페트병을, 유리를"""
    last = word[-1]
    if "가" <= last <= "힣" and (ord(last) - ord("가")) % 28 == 0:
        return word + "를"
    return word + "을"


def bin_today_quantity(user_id: str, bin_id: int) -> int:
    """오늘(한국 시간 0시 이후) 이 사용자가 이 자판기에 넣은 개수 합계 (1인당 하루 한도 검사용)"""
    rows = (
        supabase.table("recycle_logs")
        .select("quantity")
        .eq("user_id", user_id)
        .eq("bin_id", bin_id)
        .gte("created_at", today_start())
        .execute()
        .data
    )
    return sum(row["quantity"] for row in rows)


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

    found = supabase.table("bins").select("*").eq("id", body.bin_id).limit(1).execute().data
    if not found:
        raise HTTPException(404, "존재하지 않는 자판기입니다.")
    bin_row = found[0]
    # 지금 찬 정도(수거 시간 기준)와 운영 정보(운영 중인지, 받는 품목, 1인당 하루 개수) 계산 (bins.py)
    add_fill_levels([bin_row])
    add_status([bin_row])
    if not bin_row["open_now"]:
        raise HTTPException(400, f"지금은 운영 시간이 아니에요. ({bin_row['hours']})")
    if body.item_type not in bin_row["accepts"]:
        accepts = "·".join(ITEM_NAMES.get(t, t) for t in bin_row["accepts"])
        raise HTTPException(400, f"이 자판기는 {with_eul(ITEM_NAMES[body.item_type])} 받지 않아요. ({accepts}만 가능)")
    if bin_row["fill_level"] >= 100:
        raise HTTPException(400, "자판기가 가득 찼습니다. 다른 자판기를 이용해 주세요.")
    # 이 자판기에 오늘 넣은 개수 + 이번 개수가 1인당 하루 한도를 넘으면 거절
    used = bin_today_quantity(user.id, body.bin_id)
    if used + body.quantity > bin_row["daily_limit"]:
        left = max(0, bin_row["daily_limit"] - used)
        raise HTTPException(
            400,
            f"이 자판기는 1인당 하루 {bin_row['daily_limit']}개까지 넣을 수 있어요. (오늘 {left}개 더 가능)",
        )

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

    # 넣은 뒤 찬 정도 (화면 안내용). 저장은 하지 않는다: 방금 넣은 기록이 다음 계산에 자동으로 들어감
    new_fill = min(100, bin_row["fill_level"] + body.quantity * FILL_PER_ITEM)

    return {
        "points_earned": points,
        "balance": get_balance(user.id)["balance"],
        "bin_name": bin_row["name"],
        "fill_level": new_fill,
        "today_count": count + 1,
        "daily_limit": DAILY_LIMIT,
    }
