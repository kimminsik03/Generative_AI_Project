import { useEffect, useState } from "react";

// 사이트에 들어오면 뜨는 "리빈 v1 오픈" 팝업 (11/26). App.tsx에서 모든 페이지 위에 띄운다.
// - [닫기]: 이번만 닫기 (새로고침하거나 다시 들어오면 또 뜸)
// - [일주일 동안 안 보기]: 지금부터 7일 동안 안 뜸. 끝나는 시각을 브라우저(localStorage)에 저장
// - 바깥(어두운 부분)을 누르거나 Esc 키로도 닫힘

const HIDE_KEY = "rebin-popup-hide-until"; // 이 시각(밀리초)까지 안 보기
const HIDE_DAYS = 7;

// 지금 팝업을 보여 줄지: 저장된 "안 보기 끝 시각"이 아직 안 지났으면 숨김
function shouldShow() {
  try {
    const hideUntil = Number(localStorage.getItem(HIDE_KEY));
    return !(hideUntil > Date.now());
  } catch {
    return true; // 저장소를 못 쓰면(사생활 보호 모드 등) 그냥 보여 줌
  }
}

export default function OpenPopup() {
  const [open, setOpen] = useState(shouldShow);

  // Esc 키로 닫기 (열려 있을 때만 키 감시)
  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  if (!open) {
    return null;
  }

  function hideForWeek() {
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000));
    } catch {
      // 저장 실패는 무시 (이번만 닫힘)
    }
    setOpen(false);
  }

  return (
    // 바깥(어두운 배경)을 누르면 닫기. 팝업 안을 누를 때는 닫히지 않게 stopPropagation
    <div className="popup-backdrop" onClick={() => setOpen(false)}>
      <div
        className="popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="popup-tag">NEW</span>
        <h2 id="popup-title">리빈 v1 오픈!</h2>
        <p>헷갈리는 분리배출은 묻고, 페트병·캔은 넣고 포인트를 쌓아 보세요.</p>
        <ul className="popup-list">
          <li>리빈봇: 분리배출 방법을 글·사진·음성으로 물어보기</li>
          <li>자판기 지도: 인천 58곳의 찬 정도·운영 시간·투입 가능 품목</li>
          <li>인증하고 적립: 넣은 만큼 포인트, 1,000P부터 환전</li>
        </ul>
        <div className="popup-actions">
          <button type="button" className="secondary-button" onClick={hideForWeek}>
            일주일 동안 안 보기
          </button>
          <button type="button" className="primary-button" onClick={() => setOpen(false)}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
