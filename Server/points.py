"""포인트 API.

- 보유 포인트는 저장하지 않고 계산한다:
  recycle_logs.points 합계 - redemptions.amount 합계 - photo_uploads.cost 합계(챗봇 사진 추가 사용)
- user_id는 요청 값이 아니라 로그인 세션(get_current_user)에서 가져온다.
"""

from fastapi import APIRouter, Request, Response

from auth import get_current_user
from db import supabase

router = APIRouter(prefix="/api/points", tags=["points"])


def get_balance(user_id: str) -> dict:
    """적립 합계, 사용 합계, 보유 포인트를 계산한다. (환전·인증 API에서도 재사용)"""
    logs = supabase.table("recycle_logs").select("points").eq("user_id", user_id).execute().data
    redemptions = supabase.table("redemptions").select("amount").eq("user_id", user_id).execute().data
    photos = supabase.table("photo_uploads").select("cost").eq("user_id", user_id).gt("cost", 0).execute().data
    earned = sum(row["points"] for row in logs)
    spent = sum(row["amount"] for row in redemptions) + sum(row["cost"] for row in photos)
    return {"balance": earned - spent, "earned": earned, "spent": spent}


@router.get("")
def my_points(request: Request, response: Response):
    user = get_current_user(request, response)

    logs = (
        supabase.table("recycle_logs")
        .select("id, item_type, quantity, points, created_at, bins(name)")
        .eq("user_id", user.id)
        .execute()
        .data
    )
    redemptions = (
        supabase.table("redemptions")
        .select("id, amount, status, created_at")
        .eq("user_id", user.id)
        .execute()
        .data
    )
    photos = (
        supabase.table("photo_uploads")
        .select("id, cost, created_at")
        .eq("user_id", user.id)
        .gt("cost", 0)
        .execute()
        .data
    )

    history = []
    for log in logs:
        history.append(
            {
                "type": "earn",
                "id": log["id"],
                "item_type": log["item_type"],
                "quantity": log["quantity"],
                "points": log["points"],
                "bin_name": (log.get("bins") or {}).get("name", ""),
                "created_at": log["created_at"],
            }
        )
    for r in redemptions:
        history.append(
            {
                "type": "redeem",
                "id": r["id"],
                "points": -r["amount"],
                "status": r["status"],
                "created_at": r["created_at"],
            }
        )
    for p in photos:
        history.append(
            {
                "type": "photo",
                "id": p["id"],
                "points": -p["cost"],
                "created_at": p["created_at"],
            }
        )
    history.sort(key=lambda h: h["created_at"], reverse=True)

    earned = sum(log["points"] for log in logs)
    spent = sum(r["amount"] for r in redemptions) + sum(p["cost"] for p in photos)
    return {"balance": earned - spent, "earned": earned, "spent": spent, "history": history}
