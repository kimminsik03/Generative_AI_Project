"""개발용 임시 데이터 넣기 / 지우기.

사용법 (프로젝트 최상위 폴더에서):
    Server\\venv\\Scripts\\python Server\\seed_dev.py          # 임시 데이터 다시 넣기 (기존 임시 데이터는 지우고 새로)
    Server\\venv\\Scripts\\python Server\\seed_dev.py --clean  # 임시 데이터만 지우기

- 자판기는 만들지 않고, load_bins.py로 넣은 실제 자판기 앞 4곳(id 순)에 적립 기록을 남긴다. (load_bins.py 먼저 실행)
- 테스트 회원: test@rebin.dev (비밀번호는 실행할 때마다 무작위로 만들어 화면에 한 번 출력, 적립 기록과 환전 신청 1건 포함)
- 실제 사용자 데이터는 건드리지 않는다. (테스트 회원 것만 지움)
"""

import secrets
import sys
from datetime import datetime, timedelta, timezone

from db import supabase
from recycle import POINTS

TEST_EMAIL = "test@rebin.dev"
TEST_PASSWORD = secrets.token_urlsafe(9)
TEST_NAME = "테스트회원"
TEST_PHONE = "01000000000"

# 포인트 규칙은 recycle.py 의 POINTS 를 그대로 사용

# 적립 기록을 남길 실제 자판기 개수 (LOGS의 자판기 번호는 0~3)
BIN_COUNT = 4

# (며칠 전, 자판기 번호(id 순 앞 4곳 중), 품목, 개수)
LOGS = [
    (20, 0, "pet", 12),
    (18, 0, "can", 8),
    (15, 1, "pet", 20),
    (14, 2, "can", 8),
    (12, 0, "pet", 15),
    (10, 3, "can", 10),
    (8, 0, "pet", 18),
    (6, 1, "can", 8),
    (4, 0, "pet", 10),
    (2, 2, "can", 6),
    (1, 0, "pet", 9),
    (0, 1, "pet", 4),
]

# (며칠 전, 금액)
REDEMPTIONS = [
    (9, 1000),
]


def find_test_user():
    for user in supabase.auth.admin.list_users():
        if user.email == TEST_EMAIL:
            return user
    return None


def clean():
    user = find_test_user()
    if user:
        supabase.table("recycle_logs").delete().eq("user_id", user.id).execute()
        supabase.table("redemptions").delete().eq("user_id", user.id).execute()
        supabase.table("profiles").delete().eq("user_id", user.id).execute()
        supabase.auth.admin.delete_user(user.id)
    print(f"테스트 회원 삭제: {'1명' if user else '없음'}")


def seed():
    now = datetime.now(timezone.utc)

    bins = supabase.table("bins").select("id").order("id").limit(BIN_COUNT).execute().data
    if len(bins) < BIN_COUNT:
        print("자판기가 없습니다. 먼저 load_bins.py를 실행하세요.")
        return
    bin_ids = [b["id"] for b in bins]

    user = supabase.auth.admin.create_user(
        {"email": TEST_EMAIL, "password": TEST_PASSWORD, "email_confirm": True}
    ).user
    supabase.table("profiles").insert({"user_id": user.id, "name": TEST_NAME, "phone": TEST_PHONE}).execute()

    logs = []
    for days_ago, bin_index, item_type, quantity in LOGS:
        logs.append(
            {
                "user_id": user.id,
                "bin_id": bin_ids[bin_index],
                "item_type": item_type,
                "quantity": quantity,
                "points": POINTS[item_type] * quantity,
                "created_at": (now - timedelta(days=days_ago, hours=bin_index)).isoformat(),
            }
        )
    supabase.table("recycle_logs").insert(logs).execute()

    redemptions = []
    for days_ago, amount in REDEMPTIONS:
        redemptions.append(
            {
                "user_id": user.id,
                "amount": amount,
                "created_at": (now - timedelta(days=days_ago)).isoformat(),
            }
        )
    supabase.table("redemptions").insert(redemptions).execute()

    earned = sum(log["points"] for log in logs)
    spent = sum(r["amount"] for r in redemptions)
    print(f"테스트 회원: {TEST_EMAIL} / {TEST_PASSWORD} ({TEST_NAME}, {TEST_PHONE})")
    print(f"적립 {len(logs)}건 {earned}P - 환전 {spent}P = 보유 {earned - spent}P")


if __name__ == "__main__":
    clean()
    if "--clean" not in sys.argv:
        seed()
