"""환전 신청 API (옵션 기능, 시뮬레이션).

흐름: 환전 화면 → GET /api/redemptions/info (보유 포인트, 최소 금액)
      → 금액 입력 → POST /api/redemptions → 서버가 금액·잔액 확인 → redemptions 저장(= 즉시 차감)
- 실제 돈은 보내지 않는다. 계좌번호도 받지 않는다. (신청 기록만 남고 status는 '신청됨')
- 보유 포인트는 저장하지 않고 계산하므로, redemptions에 한 줄 넣는 것이 곧 차감이다. (points.py get_balance)
- user_id는 요청 값이 아니라 로그인 세션에서 가져온다. 금액·잔액 확인은 모두 서버에서 한다.
"""

import logging

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, StrictInt

from auth import get_current_user
from db import supabase
from points import get_balance

router = APIRouter(prefix="/api/redemptions", tags=["redemptions"])
log = logging.getLogger("uvicorn.error")

REDEEM_MIN = 1000  # 최소 환전 포인트
REDEEM_MAX = 1_000_000  # 한 번에 신청할 수 있는 최대 포인트 (터무니없는 값 막기)


class RedeemBody(BaseModel):
    # StrictInt: "1000"(글자)이나 1000.5(소수)는 거절하고 정수만 받는다
    amount: StrictInt = Field(ge=REDEEM_MIN, le=REDEEM_MAX)


@router.get("/info")
def redeem_info(request: Request, response: Response):
    """환전 화면에 필요한 정보: 보유 포인트, 최소 금액"""
    user = get_current_user(request, response)
    return {"balance": get_balance(user.id)["balance"], "min_amount": REDEEM_MIN}


@router.post("")
def redeem(body: RedeemBody, request: Request, response: Response):
    # (가) 누구인지 확인 (로그인 필수)
    user = get_current_user(request, response)

    # (나) 잔액 확인. 금액 범위(1,000 이상)는 RedeemBody가 이미 검사했다
    balance = get_balance(user.id)["balance"]
    if body.amount > balance:
        raise HTTPException(400, f"보유 포인트가 부족합니다. (보유 {balance:,}P)")

    # (다) 신청 기록 = 차감. status는 DB 기본값 '신청됨'
    # 참고: 잔액 확인과 저장 사이에 같은 사람이 동시에 두 번 신청하면 둘 다 통과할 수 있다.
    #       화면에서 버튼을 잠가 막고, 시뮬레이션이라 DB 잠금까지는 하지 않는다.
    try:
        row = (
            supabase.table("redemptions")
            .insert({"user_id": user.id, "amount": body.amount})
            .execute()
            .data[0]
        )
    except Exception:
        log.exception("환전 신청 저장 실패")
        raise HTTPException(500, "환전 신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.")

    # (라) 신청 내용과 남은 포인트를 돌려준다
    return {
        "redemption": {
            "id": row["id"],
            "amount": row["amount"],
            "status": row["status"],
            "created_at": row["created_at"],
        },
        "balance": balance - body.amount,
    }
