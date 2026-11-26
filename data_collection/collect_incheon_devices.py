
import json
import time
from pathlib import Path
from urllib.parse import quote

import requests

BASE_DIR = Path(__file__).resolve().parent

LOCATION_FILE = BASE_DIR / "incheon_pet_locations.json"
OUTPUT_FILE = BASE_DIR / "incheon_devices.json"

API_URL = "https://www.superbin.co.kr/_api/device"

with LOCATION_FILE.open("r", encoding="utf-8-sig") as file:
    locations = json.load(file)

device_ids = sorted({
    device_id
    for location in locations
    for device_id in location.get("devices", [])
})

print(f"수집 대상 기기 ID: {len(device_ids)}개")

all_devices = []

for start in range(0, len(device_ids), 30):
    batch = device_ids[start:start + 30]

    filter_data = {
        "is_shown_user": "true",
        "id": "in:" + ",".join(batch)
    }

    params = {
        "filter": json.dumps(filter_data, ensure_ascii=False)
    }

    response = requests.get(
        API_URL,
        params=params,
        headers={"Accept": "application/json"},
        timeout=20
    )

    response.raise_for_status()
    result = response.json()

    devices = result.get("list", [])
    all_devices.extend(devices)

    print(
        f"{min(start + len(batch), len(device_ids))}/"
        f"{len(device_ids)}개 ID 처리, "
        f"응답 {len(devices)}개"
    )

    time.sleep(0.5)

unique_devices = {
    device["id"]: device
    for device in all_devices
    if device.get("id")
}

with OUTPUT_FILE.open("w", encoding="utf-8") as file:
    json.dump(
        list(unique_devices.values()),
        file,
        ensure_ascii=False,
        indent=2
    )

print(f"\n수집 완료: {len(unique_devices)}개 기기")
print(f"저장 파일: {OUTPUT_FILE}")
print(f"응답되지 않은 ID: {len(device_ids) - len(unique_devices)}개")
