"""실제 자판기(인천) 데이터를 bins 테이블에 넣는다.

사용법 (프로젝트 최상위 폴더에서):
    Server\\venv\\Scripts\\python Server\\load_bins.py

하는 일:
1. "[테스트]" 자판기와 그 자판기를 가리키는 적립 기록을 지운다.
2. data_collection/incheon_bins.json(팀원이 수집한 인천 58곳)을 읽어 bins에 넣는다.
   - 이미 같은 이름이 있으면 새로 넣지 않고 정보만 다시 채운다 → 여러 번 실행해도 중복되지 않는다.
   - 찬 정도는 넣지 않는다. (bins.py가 수거 시간 기준으로 계산)
3. 자판기별 운영 정보 (11/26):
   - accepts(받는 품목): 수퍼빈 실제 자료(incheon_pet_locations.json의 input_wastes). "투명 페트" → pet, "캔" → can
   - 운영 시간·1인당 하루 개수: 실제 자료에 없어서 무작위. 자판기 이름을 씨앗으로 써서 다시 실행해도 같은 값
4. 필요한 DB 칸 (없으면 Supabase SQL 편집기에서 먼저 실행):
       alter table bins add column address text;
       alter table bins
         add column accepts text[] not null default '{pet}',
         add column open_days text not null default 'everyday' check (open_days in ('weekdays', 'everyday')),
         add column open_hour int not null default 0 check (open_hour between 0 and 23),
         add column close_hour int not null default 24 check (close_hour between 1 and 24),
         add column daily_limit int not null default 100 check (daily_limit > 0);
"""

import json
import random
from pathlib import Path

from postgrest.exceptions import APIError

from db import supabase

DATA_DIR = Path(__file__).resolve().parent.parent / "data_collection"
DATA_FILE = DATA_DIR / "incheon_bins.json"
WASTE_FILE = DATA_DIR / "incheon_pet_locations.json"  # 장소별 받는 품목(input_wastes)
TEST_PREFIX = "[테스트]"

# 수퍼빈 품목 이름 → 우리 item_type (유리병 등 우리가 안 받는 품목은 무시)
WASTE_TYPES = {"투명 페트": "pet", "캔": "can"}

# 운영 시간 후보 (요일, 여는 시각, 닫는 시각). 무작위로 하나를 고른다
HOURS_CHOICES = [
    ("weekdays", 9, 18),  # 평일 09:00~18:00 (관공서·행정복지센터 같은 곳)
    ("weekdays", 9, 20),
    ("everyday", 10, 22),  # 매일 10:00~22:00 (마트 같은 곳)
    ("everyday", 9, 21),
    ("everyday", 0, 24),  # 24시간
]
# 1인당 하루 넣을 수 있는 개수 후보
DAILY_LIMIT_CHOICES = [50, 100, 200]


def remove_test_bins():
    test_bins = supabase.table("bins").select("id").like("name", f"{TEST_PREFIX}%").execute().data
    bin_ids = [b["id"] for b in test_bins]
    if not bin_ids:
        return 0
    # 적립 기록이 자판기를 참조하므로 기록부터 지운다
    supabase.table("recycle_logs").delete().in_("bin_id", bin_ids).execute()
    supabase.table("bins").delete().in_("id", bin_ids).execute()
    return len(bin_ids)


def bin_details(location: dict, wastes: dict[str, list[str]]) -> dict:
    """한 자판기의 주소 + 운영 정보 (DB에 넣을 칸들)"""
    name = location["name"]
    accepts = sorted({WASTE_TYPES[w] for w in wastes.get(name, []) if w in WASTE_TYPES}, key=["pet", "can"].index)
    # 이름이 같으면 항상 같은 무작위 값 (random.Random(씨앗))
    rng = random.Random(name)
    open_days, open_hour, close_hour = rng.choice(HOURS_CHOICES)
    return {
        "address": location["address"],
        "accepts": accepts or ["pet"],
        "open_days": open_days,
        "open_hour": open_hour,
        "close_hour": close_hour,
        "daily_limit": rng.choice(DAILY_LIMIT_CHOICES),
    }


def load_real_bins():
    with DATA_FILE.open("r", encoding="utf-8-sig") as file:
        locations = json.load(file)
    with WASTE_FILE.open("r", encoding="utf-8-sig") as file:
        wastes = {loc["name"]: loc.get("input_wastes", []) for loc in json.load(file)}

    existing = supabase.table("bins").select("id, name").execute().data
    existing_ids = {b["name"]: b["id"] for b in existing}

    rows = []
    updated = 0
    for location in locations:
        name = location["name"]
        details = bin_details(location, wastes)
        if name in existing_ids:
            # 이미 있는 자판기: 정보만 다시 채운다 (id가 GENERATED ALWAYS라 upsert 대신 한 곳씩 update)
            supabase.table("bins").update(details).eq("id", existing_ids[name]).execute()
            updated += 1
            continue
        rows.append({"name": name, "lat": location["lat"], "lng": location["lng"], **details})

    if rows:
        supabase.table("bins").insert(rows).execute()
    return len(locations), len(rows), updated


if __name__ == "__main__":
    removed = remove_test_bins()
    try:
        total, added, updated = load_real_bins()
    except APIError:
        print("bins 테이블에 필요한 칸이 없습니다. 이 파일 맨 위 설명의 SQL을 Supabase SQL 편집기에서 먼저 실행하세요.")
        raise SystemExit(1)
    print(f"[테스트] 자판기 {removed}개 삭제")
    print(f"인천 자판기 {total}곳: 새로 {added}곳, 정보 채움 {updated}곳")
