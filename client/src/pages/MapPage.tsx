
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import type { BinStatus } from "../bins";
import { ITEM_LABELS } from "../format";

// 서버 GET /api/bins 가 주는 자판기 (DB bins 테이블 + 운영 정보)
type MapBin = BinStatus & {
  id: number;
  name: string;
  lat: number;
  lng: number;
  fill_level: number;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char];
  });
}

export default function MapPage() {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState("");
  // /map?bin=번호 로 들어오면(챗봇의 자판기 링크) 그 자판기로 이동해서 정보창을 연다
  const [searchParams] = useSearchParams();
  const selectedId = Number(searchParams.get("bin")) || null;

  useEffect(() => {
    if (!mapRef.current) {
      return;
    }

    const map = new naver.maps.Map(mapRef.current, {
      center: new naver.maps.LatLng(37.49, 126.68),
      zoom: 10,
    });

    const infoWindow = new naver.maps.InfoWindow({
      content: "",
      borderWidth: 1,
      // 색 변수 → 나이트 모드에서도 정보창 글자가 보이게 (11/26)
      borderColor: "var(--dot)",
      backgroundColor: "var(--bg)",
    });

    // 지도를 떠난 뒤에 응답이 오면 마커를 그리지 않는다
    let cancelled = false;

    // 자판기 목록을 받아서 마커를 그린다
    function drawMarkers(bins: MapBin[]) {
      for (const bin of bins) {
        let markerColor = "#22C55E";

        if (bin.fill_level >= 80) {
          markerColor = "#EF4444";
        } else if (bin.fill_level >= 50) {
          markerColor = "#EAB308";
        }

        const marker = new naver.maps.Marker({
          position: new naver.maps.LatLng(bin.lat, bin.lng),
          map: map,
          title: bin.name,
          icon: {
            content: `
              <div style="
                width: 16px;
                height: 16px;
                background: ${markerColor};
                border: 2px solid white;
                border-radius: 50%;
                box-shadow: 0 1px 4px rgba(0,0,0,0.4);
              "></div>
            `,
            anchor: new naver.maps.Point(10, 10),
          },
        });

        naver.maps.Event.addListener(marker, "click", () => {
          const name = escapeHtml(bin.name);

          let status = "여유";

          if (bin.fill_level >= 80) {
            status = "가득 참";
          } else if (bin.fill_level >= 50) {
            status = "보통";
          }

          infoWindow.setContent(`
            <div style="padding: 12px; min-width: 150px;">
              <strong>${name}</strong>
              ${bin.address ? `<p style="margin: 6px 0 0; font-size: 12px; color: var(--text); opacity: 0.6;">${escapeHtml(bin.address)}</p>` : ""}
              <p style="margin: 8px 0;">
                찬 정도: ${bin.fill_level}%
              </p>
              <p style="margin: 0;">
                상태: ${status}
              </p>
              <p style="margin: 8px 0 0;">
                투입 가능: ${bin.accepts.map((t) => ITEM_LABELS[t] ?? t).join(", ")}
              </p>
              <p style="margin: 4px 0 0;">
                1인당 하루 ${bin.daily_limit}개까지
              </p>
              <p style="margin: 4px 0 0;">
                운영: ${escapeHtml(bin.hours)}
                <strong style="color: ${bin.open_now ? "var(--main)" : "var(--error)"};">
                  ${bin.open_now ? "운영 중" : "운영 종료"}
                </strong>
              </p>
            </div>
          `);

          infoWindow.open(map, marker);
        });

        // 챗봇에서 누른 자판기면: 지도 가운데로 옮기고 확대한 뒤, 클릭한 것처럼 정보창 열기
        if (bin.id === selectedId) {
          map.setCenter(marker.getPosition());
          map.setZoom(16);
          naver.maps.Event.trigger(marker, "click");
        }
      }
    }

    api<{ bins: MapBin[] }>("/bins")
      .then((res) => {
        if (!cancelled) {
          drawMarkers(res.bins);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("자판기 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
      });

    naver.maps.Event.addListener(map, "click", () => {
      infoWindow.close();
    });

    return () => {
      cancelled = true;
      map.destroy();
    };
  }, [selectedId]);

  return (
    <div className="map-page">
      <header className="map-header">
        <h1>ReBin 회수기 위치 안내</h1>
        <p>
          인천 지역의 ReBin 회수기 위치와 현재 적재 상태를 확인할 수 있어요.
        </p>
      </header>

      <section className="map-guide card">
        <h2 className="card-title">적재 상태 안내</h2>

        <div className="map-legend">
          <div className="map-legend-item">
            <span className="map-marker map-marker-low" />
            <span>여유 (0~49%)</span>
          </div>

          <div className="map-legend-item">
            <span className="map-marker map-marker-medium" />
            <span>보통 (50~79%)</span>
          </div>

          <div className="map-legend-item">
            <span className="map-marker map-marker-high" />
            <span>가득 참 (80~100%)</span>
          </div>
        </div>
      </section>

      {error && <p className="form-error">{error}</p>}

      <div ref={mapRef} className="map" />

      <p className="map-notice">
        지도에 표시된 마커를 클릭하면 회수기의 이름과 적재율, 현재 상태를 확인할 수 있습니다.
      </p>
    </div>
  );
}
