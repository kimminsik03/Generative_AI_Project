import { api } from "./api";

// 자판기 운영 정보 (11/26, 서버 bins.py의 add_status). 자판기마다 다르다
export type BinStatus = {
  address?: string | null;
  accepts: string[]; // 받는 품목 item_type (예: ["pet"], ["pet", "can"])
  hours: string; // 운영 시간 문구 (예: "평일 09:00~18:00", "24시간")
  open_now: boolean; // 지금 운영 중인지
  daily_limit: number; // 이 자판기에 1인당 하루 넣을 수 있는 개수
};

export type NearbyBin = BinStatus & {
  id: number;
  name: string;
  fill_level: number; // 찬 정도(%)
  distance_km: number | null;
};

export const FULL_LEVEL = 80; // 이 이상이면 "거의 참"으로 강조

// 브라우저 위치. 권한 거부·미지원·시간 초과면 null
// 홈 화면(가까운 자판기)과 챗봇(자판기 질문)이 같이 쓴다.
// 실패해도 오류를 내지 않고 null을 준다 → 위치 없이도 화면과 챗봇은 계속 쓸 수 있게
// Promise: "나중에 결과를 줄게"라는 약속. 받는 쪽은 await 또는 .then()으로 결과를 기다린다
export function getPosition(): Promise<GeolocationCoordinates | null> {
  return new Promise((resolve) => {
    // 위치 기능이 없는 브라우저면 바로 null
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    // 브라우저에 현재 위치 요청. 처음이면 "위치를 허용할까요?" 팝업이 뜬다
    // (노트북은 GPS가 없어 주변 Wi-Fi로 추정 → 수십~수백 m 오차. localhost나 https 주소에서만 동작)
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords), // 성공: 위도(latitude)·경도(longitude)
      () => resolve(null), // 실패: 권한 거부 등
      { timeout: 5000 }, // 5초 안에 못 받으면 포기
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
