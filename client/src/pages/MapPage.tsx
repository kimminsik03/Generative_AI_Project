
import { useEffect, useRef } from "react";
import bins from "../data/bins.json";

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
      borderColor: "#cccccc",
      backgroundColor: "#ffffff",
    });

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
            <p style="margin: 8px 0;">
              찬 정도: ${bin.fill_level}%
            </p>
            <p style="margin: 0;">
              상태: ${status}
            </p>
          </div>
        `);

        infoWindow.open(map, marker);
      });
    }

    naver.maps.Event.addListener(map, "click", () => {
      infoWindow.close();
    });

    return () => {
      map.destroy();
    };
  }, []);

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

      <div ref={mapRef} className="map" />

      <p className="map-notice">
        지도에 표시된 마커를 클릭하면 회수기의 이름과 적재율, 현재 상태를 확인할 수 있습니다.
      </p>
    </div>
  );
}
