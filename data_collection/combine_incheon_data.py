
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

LOCATION_FILE = BASE_DIR / "incheon_pet_locations.json"
DEVICE_FILE = BASE_DIR / "incheon_devices.json"
OUTPUT_FILE = BASE_DIR / "incheon_bins.json"

with LOCATION_FILE.open("r", encoding="utf-8-sig") as file:
    locations = json.load(file)

with DEVICE_FILE.open("r", encoding="utf-8-sig") as file:
    devices = json.load(file)

device_by_id = {
    device["id"]: device
    for device in devices
    if device.get("id")
}

bins = []

for location in locations:
    location_device_ids = location.get("devices", [])

    pet_devices = []

    for device_id in location_device_ids:
        device = device_by_id.get(device_id)

        if device is None:
            continue

        input_wastes = device.get("input_wastes", [])

        if "투명 페트" in input_wastes:
            pet_devices.append(device)

    if not pet_devices:
        continue

    bins.append({
        "name": location.get("name", "이름 없음"),
        "address": location.get("address", ""),
        "lat": location.get("latitude"),
        "lng": location.get("longitude"),
        "device_count": len(pet_devices),
        "device_names": [
            device.get("name", "이름 없음")
            for device in pet_devices
        ],
        "device_ids": [
            device.get("id")
            for device in pet_devices
        ],
        "fill_level": 50
    })

with OUTPUT_FILE.open("w", encoding="utf-8") as file:
    json.dump(
        bins,
        file,
        ensure_ascii=False,
        indent=2
    )

total_devices = sum(item["device_count"] for item in bins)

print(f"전체 장소 데이터: {len(locations)}개")
print(f"전체 기기 데이터: {len(devices)}개")
print(f"최종 지도 장소: {len(bins)}개")
print(f"페트병 회수기: {total_devices}대")
print(f"저장 파일: {OUTPUT_FILE}")
