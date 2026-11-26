import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import { fetchNearbyBins, type NearbyBin } from "../bins";
import FillBar from "../components/FillBar";
import { formatDistance, formatPoints } from "../format";

type PointsResponse = {
  balance: number;
};

export default function Home() {
  const { user } = useAuth();

  return (
    <section className="home">
      {/* 소개: 사이트가 뭘 하는지 한눈에. 메인 버튼(채움) = 챗봇, 보조 버튼(테두리) = 지도
          (로고는 상단 메뉴에 있으므로 본문에서는 빼고 제목부터 시작) */}
      <div className="home-hero">
        <h1>헷갈리면 묻고, 넣으면 쌓이고</h1>
        <p>분리배출 방법은 리빈봇에게, 페트병·캔·유리병은 가까운 ReBin 자판기에.</p>
        <div className="home-hero-actions">
          <Link to="/chat" className="primary-button">
            리빈봇에게 묻기
          </Link>
          <Link to="/map" className="secondary-button">
            자판기 찾기
          </Link>
        </div>
      </div>

      {/* 카드 3개를 2단으로: 왼쪽 = 가까운 자판기, 오른쪽 = 포인트·이용 방법 (자리는 styles.css의 grid-template-areas)
          로그인하면 포인트가 위(휴대폰에서는 맨 위), 비로그인이면 이용 방법이 위이고 로그인 안내는 맨 아래 */}
      <div className={user ? "home-grid" : "home-grid guest"}>
        <div className="home-area-bins">
          <NearbyBins />
        </div>
        <div className="home-area-point">
          <PointCard />
        </div>
        <div className="home-area-howto">
          <HowToUse />
        </div>
      </div>
    </section>
  );
}

// 이용 방법 3단계 (로그인 여부와 관계없이 모두에게)
// 포인트 숫자는 서버 Server/recycle.py의 POINTS, 최소 환전은 Server/redeem.py의 REDEEM_MIN과 같게 맞출 것 (화면 안내용)
const STEPS = [
  { title: "자판기 찾기", text: "지도에서 가까운 자판기와 찬 정도를 확인해요." },
  { title: "인증하고 넣기", text: "자판기 앞에서 인증 버튼으로 본인 확인 후 넣어요." },
  { title: "포인트 받기", text: "페트병 10P · 캔 15P · 유리병 20P. 1,000P부터 환전할 수 있어요." },
];

function HowToUse() {
  return (
    <div className="card">
      <p className="card-title">이렇게 이용해요</p>
      <ol className="howto-list">
        {STEPS.map((step, i) => (
          <li key={step.title}>
            <span className="howto-number">{i + 1}</span>
            <div>
              <p className="howto-title">{step.title}</p>
              <p className="howto-text">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function PointCard() {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      return;
    }
    api<PointsResponse>("/points")
      .then((res) => setBalance(res.balance))
      .catch((err) => setError(err instanceof Error ? err.message : "포인트를 불러오지 못했습니다."));
  }, [user]);

  if (!user) {
    return (
      <div className="card point-card">
        <p className="card-title">보유 포인트</p>
        <p className="card-empty">로그인하고 포인트를 확인하세요.</p>
        <Link to="/login" className="primary-button">
          로그인
        </Link>
      </div>
    );
  }

  return (
    <div className="card point-card">
      {/* 제목 줄 오른쪽에 인증 버튼 (자판기 앞에서 누르는 버튼) */}
      <div className="point-card-head">
        <p className="card-title">{user.name}님의 보유 포인트</p>
        <Link to="/recycle" className="primary-button">
          인증
        </Link>
      </div>
      {error ? (
        <p className="form-error">{error}</p>
      ) : (
        <p className="point-balance">
          {balance === null ? <span className="skeleton skeleton-balance" /> : `${formatPoints(balance)} P`}
        </p>
      )}
      <div className="card-actions">
        <Link to="/redeem" className="secondary-button">
          환전하기
        </Link>
        <Link to="/points" className="secondary-button">
          포인트 내역
        </Link>
      </div>
    </div>
  );
}

function NearbyBins() {
  const [bins, setBins] = useState<NearbyBin[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchNearbyBins(3)
      .then(setBins)
      .catch((err) => setError(err instanceof Error ? err.message : "자판기 정보를 불러오지 못했습니다."));
  }, []);

  return (
    <div className="card">
      <p className="card-title">가까운 자판기</p>
      {error && <p className="form-error">{error}</p>}
      {/* 불러오는 동안: 자판기 3줄 자리에 회색 막대(스켈레톤)가 깜빡임 */}
      {!error && bins === null && (
        <ul className="bin-list" aria-label="불러오는 중">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              <span className="skeleton skeleton-line" />
              <span className="skeleton skeleton-bar" />
            </li>
          ))}
        </ul>
      )}
      {bins !== null && bins.length === 0 && <p className="card-empty">등록된 자판기가 없습니다.</p>}
      {bins !== null && bins.length > 0 && (
        <ul className="bin-list">
          {bins.map((bin) => (
            <li key={bin.id}>
              <div className="bin-info">
                <span className="bin-name">{bin.name}</span>
                {bin.distance_km !== null && <span className="bin-distance">{formatDistance(bin.distance_km)}</span>}
              </div>
              <FillBar level={bin.fill_level} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
