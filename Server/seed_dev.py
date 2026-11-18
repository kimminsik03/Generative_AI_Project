"""개발용 임시 데이터 넣기 / 지우기.

사용법 (프로젝트 최상위 폴더에서):
    Server\\venv\\Scripts\\python Server\\seed_dev.py          # 임시 데이터 다시 넣기 (기존 임시 데이터는 지우고 새로)
    Server\\venv\\Scripts\\python Server\\seed_dev.py --clean  # 임시 데이터만 지우기

- 자판기 이름은 모두 "[테스트]"로 시작한다. 팀원이 조사한 실제 자판기 데이터로 바꾸기 전에 --clean 으로 지운다.
- 테스트 회원: test@rebin.dev / test1234 (적립 기록과 환전 신청 1건 포함)
- 실제 사용자 데이터는 건드리지 않는다. ("[테스트]" 자판기와 테스트 회원 것만 지움)
"""

import sys
from datetime import datetime, timedelta, timezone

from db import supabase
from recycle import POINTS

TEST_PREFIX = "[테스트]"
TEST_EMAIL = "test@rebin.dev"
TEST_PASSWORD = "test1234"
TEST_NAME = "테스트회원"
TEST_PHONE = "01000000000"

# 포인트 규칙은 recycle.py 의 POINTS 를 그대로 사용

# 서울 주요 지점 근처 (좌표는 대략적인 값)
BINS = [
    {"name": "강남역 11번 출구", "lat": 37.4985, "lng": 127.0281, "fill_level": 35},
    {"name": "역삼역 3번 출구", "lat": 37.5006, "lng": 127.0364, "fill_level": 80},
    {"name": "선릉역 공원 앞", "lat": 37.5045, "lng": 127.0490, "fill_level": 10},
    {"name": "서울시청 광장", "lat": 37.5663, "lng": 126.9779, "fill_level": 55},
    {"name": "광화문역 2번 출구", "lat": 37.5710, "lng": 126.9768, "fill_level": 95},
    {"name": "홍대입구역 9번 출구", "lat": 37.5572, "lng": 126.9245, "fill_level": 60},
    {"name": "신촌역 대학가", "lat": 37.5551, "lng": 126.9368, "fill_level": 20},
    {"name": "잠실역 롯데월드 앞", "lat": 37.5133, "lng": 127.1001, "fill_level": 45},
]

# (며칠 전, 자판기 번호(BINS 순서), 품목, 개수)
LOGS = [
    (20, 0, "pet", 12),
    (18, 0, "can", 8),
    (15, 1, "pet", 20),
    (14, 2, "glass", 5),
    (12, 0, "pet", 15),
    (10, 3, "can", 10),
    (8, 0, "pet", 18),
    (6, 1, "glass", 7),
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
    test_bins = supabase.table("bins").select("id").like("name", f"{TEST_PREFIX}%").execute().data
    bin_ids = [b["id"] for b in test_bins]

    if user:
        supabase.table("recycle_logs").delete().eq("user_id", user.id).execute()
        supabase.table("redemptions").delete().eq("user_id", user.id).execute()
        supabase.table("profiles").delete().eq("user_id", user.id).execute()
        supabase.auth.admin.delete_user(user.id)
    if bin_ids:
        supabase.table("recycle_logs").delete().in_("bin_id", bin_ids).execute()
        supabase.table("bins").delete().in_("id", bin_ids).execute()

    print(f"임시 데이터 삭제: 자판기 {len(bin_ids)}개, 테스트 회원 {'1명' if user else '없음'}")


def seed():
    now = datetime.now(timezone.utc)

    rows = [{**b, "name": f"{TEST_PREFIX} {b['name']}"} for b in BINS]
    bins = supabase.table("bins").insert(rows).execute().data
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
    print(f"자판기 {len(bins)}개 추가")
    print(f"테스트 회원: {TEST_EMAIL} / {TEST_PASSWORD} ({TEST_NAME}, {TEST_PHONE})")
    print(f"적립 {len(logs)}건 {earned}P - 환전 {spent}P = 보유 {earned - spent}P")


if __name__ == "__main__":
    clean()
    if "--clean" not in sys.argv:
        seed()
