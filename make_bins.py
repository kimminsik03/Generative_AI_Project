
import json
from pathlib import Path

source = Path("data_collection/seoul_bins.json")
target = Path("client/src/data/bins.json")

with source.open("r", encoding="utf-8-sig") as file:
    locations = json.load(file)

bins = []

for location in locations:
    bins.append({
        "name": location["name"],
        "lat": location["lat"],
        "lng": location["lng"],
        "fill_level": location["fill_level"]
    })

target.parent.mkdir(parents=True, exist_ok=True)

with target.open("w", encoding="utf-8") as file:
    json.dump(bins, file, ensure_ascii=False, indent=2)

print(f"변환 완료: {len(bins)}개 장소")
print(f"저장 위치: {target}")
