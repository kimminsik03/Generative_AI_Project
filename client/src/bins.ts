import { api } from "./api";

export type NearbyBin = {
  id: number;
  name: string;
  fill_level: number; // 찬 정도(%)
  distance_km: number | null;
};

export const FULL_LEVEL = 80; // 이 이상이면 "거의 참"으로 강조

// 브라우저 위치. 권한 거부·미지원·시간 초과면 null
function getPosition(): Promise<GeolocationCoordinates | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      () => resolve(null),
      { timeout: 5000 },
    );
  });
}

// 가까운 자판기 목록. 위치를 모르면 거리 없이 서버 기본 순서로 받는다.
export async function fetchNearbyBins(limit: number): Promise<NearbyBin[]> {
  const coords = await getPosition();
  const params = new URLSearchParams({ limit: String(limit) });
  if (coords) {
    params.set("lat", String(coords.latitude));
    params.set("lng", String(coords.longitude));
  }
  const res = await api<{ bins: NearbyBin[] }>(`/bins/nearby?${params}`);
  return res.bins;
}
