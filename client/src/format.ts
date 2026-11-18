// 화면 표시용 변환 함수 모음

// DB의 item_type 값 → 화면 이름
export const ITEM_LABELS: Record<string, string> = {
  pet: "페트병",
  can: "캔",
  glass: "유리병",
};

// 1480 → "1,480"
export function formatPoints(points: number) {
  return points.toLocaleString("ko-KR");
}

// 0.08 → "80m", 2.03 → "2.0km"
export function formatDistance(km: number) {
  if (km < 1) {
    return `${Math.round(km * 1000)}m`;
  }
  return `${km.toFixed(1)}km`;
}
