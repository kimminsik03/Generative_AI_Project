import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import { formatPoints, ITEM_LABELS } from "../format";

// 포인트 내역 페이지 (/points): 보유 포인트와 적립·사용 기록을 보여준다

// 내역 한 줄의 모양 (type에 따라 칸이 다름)
type HistoryItem =
  | {
      // 적립 (자판기 인증)
      type: "earn";
      id: number;
      item_type: string;
      quantity: number;
      points: number;
      bin_name: string;
      created_at: string;
    }
  | {
      // 환전 신청
      type: "redeem";
      id: number;
      points: number;
      status: string;
      created_at: string;
    }
  | {
      // 챗봇 사진 질문 추가 사용 (무료 사용분은 내역에 없음)
      type: "photo";
      id: number;
      points: number;
      created_at: string;
    };

// 내역 한 줄의 제목 (예: "페트병 3개", "환전 신청 (신청됨)")
function historyTitle(h: HistoryItem) {
  if (h.type === "earn") {
    return `${ITEM_LABELS[h.item_type] ?? h.item_type} ${h.quantity}개`;
  }
  if (h.type === "redeem") {
    return `환전 신청 (${h.status})`;
  }
  return "챗봇 사진 질문";
}

// GET /api/points 응답 모양
type PointsResponse = {
  balance: number;
  earned: number;
  spent: number;
  history: HistoryItem[];
};

// 2026-11-17T11:03:56+00:00 → 2026.11.17 20:03
function formatDate(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Points() {
  const { user } = useAuth();
  // data: 서버에서 받은 포인트 정보 (받기 전에는 null)
  const [data, setData] = useState<PointsResponse | null>(null);
  const [error, setError] = useState("");

  // 페이지가 열리면 서버에 포인트 내역을 요청
  useEffect(() => {
    if (!user) {
      return;
    }
    api<PointsResponse>("/points")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "포인트 내역을 불러오지 못했습니다."));
  }, [user]);

  // 로그인하지 않았으면 로그인 페이지로 보냄
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="points">
      <h1>포인트 내역</h1>
      {error && <p className="form-error">{error}</p>}
      {!error && data === null && <p>불러오는 중...</p>}
      {data && (
        <>
          {/* 보유 포인트 카드 */}
          <div className="card">
            <p className="card-title">보유 포인트</p>
            <p className="point-balance">{formatPoints(data.balance)} P</p>
            <p className="points-summary">
              적립 {formatPoints(data.earned)} P · 사용 {formatPoints(data.spent)} P
            </p>
          </div>

          {/* 내역 목록 (최신순, 적립은 +, 사용은 -) */}
          <div className="card">
            {data.history.length === 0 && <p className="card-empty">아직 내역이 없습니다.</p>}
            <ul className="history-list">
              {data.history.map((h) => (
                <li key={`${h.type}-${h.id}`}>
                  <div>
                    <p className="history-title">{historyTitle(h)}</p>
                    <p className="history-sub">
                      {formatDate(h.created_at)}
                      {h.type === "earn" && ` · ${h.bin_name}`}
                    </p>
                  </div>
                  <span className={h.points >= 0 ? "history-points plus" : "history-points minus"}>
                    {h.points >= 0 ? "+" : ""}
                    {formatPoints(h.points)} P
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
