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

// 최소 환전 포인트 (Server/redeem.py의 REDEEM_MIN과 같게. 화면 안내용)
const REDEEM_MIN = 1000;

// 홈 화면: 소개 → (로그인) 포인트 줄 / (비로그인) 로그인 안내 줄 → 2단 카드(가까운 자판기 | 이용 방법)
export default function Home() {
  const { user } = useAuth();

  return (
    <section className="home">
      {/* 소개: 왼쪽 제목·설명, 오른쪽 버튼 (메인 = 챗봇 채움, 보조 = 지도 테두리)
          로고는 상단 메뉴에 있으므로 본문에서는 빼고 제목부터 시작 */}
      <div className="home-hero">
        <div>
          <span className="home-tag">AI 분리배출 가이드 &amp; 스마트 수거함</span>
          <h1>헷갈리면 묻고, 넣으면 쌓이고</h1>
          <p>분리배출 방법은 리빈봇에게, 페트병·캔·유리병은 가까운 ReBin 자판기에.</p>
        </div>
        <div className="home-hero-actions">
          <Link to="/chat" className="primary-button">
            리빈봇에게 묻기
          </Link>
          <Link to="/map" className="secondary-button">
            자판기 찾기
          </Link>
        </div>
      </div>

      {/* 로그인 여부에 따라 한 줄 막대: 포인트(인증·내역) 또는 로그인 안내 */}
      {user ? <PointBar name={user.name} /> : <LoginBar />}

      {/* 2단 카드: 왼쪽 넓게(7) 자판기, 오른쪽(5) 이용 방법. 휴대폰에서는 한 줄 */}
      <div className="home-grid">
        <NearbyBins />
        <HowToUse />
      </div>
    </section>
  );
}

// 로그인: 보유 포인트 + 자판기 인증하기·포인트 내역 버튼
function PointBar({ name }: { name: string }) {
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<PointsResponse>("/points")
      .then((res) => setBalance(res.balance))
      .catch((err) => setError(err instanceof Error ? err.message : "포인트를 불러오지 못했습니다."));
  }, []);

  return (
    <div className="home-bar home-bar-point">
      <div className="home-bar-info">
        <span className="home-bar-icon big">P</span>
        <div>
          <p className="home-bar-label">{name}님의 보유 포인트</p>
          {error ? (
            <p className="form-error">{error}</p>
          ) : (
            <p className="home-balance">
              {balance === null ? <span className="skeleton skeleton-balance" /> : `${formatPoints(balance)} P`}
              {/* 환전할 수 있으면 환전 화면 링크, 아니면 기준 안내 */}
              {balance !== null &&
                (balance >= REDEEM_MIN ? (
                  <Link to="/redeem" className="home-redeem">
                    환전하기 →
                  </Link>
                ) : (
                  <span className="home-redeem-note">{formatPoints(REDEEM_MIN)}P부터 환전 가능</span>
                ))}
            </p>
          )}
        </div>
      </div>
      <div className="home-bar-actions">
        <Link to="/recycle" className="primary-button">
          자판기 인증하기
        </Link>
        <Link to="/points" className="secondary-button">
          포인트 내역
        </Link>
      </div>
    </div>
  );
}

// 비로그인: 로그인하면 쓸 수 있는 것 안내 + 로그인하기 버튼
function LoginBar() {
  return (
    <div className="home-bar">
      <div className="home-bar-info">
        <span className="home-bar-icon">P</span>
        <p>
          <Link to="/login" className="home-bar-strong">
            로그인
          </Link>
          하면 보유 포인트 확인과 리빈봇 사진 질문·대화 저장(최대 10개)을 이용할 수 있어요.
        </p>
      </div>
      <Link to="/login" className="primary-button home-bar-button">
        로그인하기
      </Link>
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
    <div className="card home-card">
      <div className="home-card-head">
        <p className="card-title">
          가까운 자판기 <span className="home-chip">실시간 현황</span>
        </p>
        <Link to="/map" className="home-more">
          지도에서 전체보기 →
        </Link>
      </div>

      {error && <p className="form-error">{error}</p>}
      {bins !== null && bins.length === 0 && <p className="card-empty">등록된 자판기가 없습니다.</p>}
      <ul className="home-bins">
        {/* 불러오는 동안: 자판기 3칸 자리에 회색 막대(스켈레톤)가 깜빡임 */}
        {!error &&
          bins === null &&
          [1, 2, 3].map((n) => (
            <li key={n}>
              <span className="skeleton skeleton-line" />
              <span className="skeleton skeleton-bar" />
            </li>
          ))}
        {bins?.map((bin) => (
          <li key={bin.id}>
            <div className="home-bin-row">
              <span className="home-bin-name">{bin.name}</span>
              <span className="home-bin-meta">
                {bin.distance_km !== null && `${formatDistance(bin.distance_km)} · `}
                <strong>{bin.fill_level}% 참</strong>
              </span>
            </div>
            <FillBar level={bin.fill_level} showText={false} />
          </li>
        ))}
      </ul>

      <p className="home-note">* 100% 찬 자판기에는 넣을 수 없어요. 수거는 월·수·금·일 오전 10시예요.</p>
    </div>
  );
}

// 이용 방법 3단계 + 품목별 적립 기준 (로그인 여부와 관계없이 모두에게)
// 포인트 숫자는 Server/recycle.py의 POINTS와 같게 맞출 것 (화면 안내용)
const STEPS = [
  { title: "자판기 찾기", text: "지도에서 가까운 자판기 위치와 지금 찬 정도를 확인해요." },
  { title: "인증하고 넣기", text: "자판기 앞에서 인증 버튼으로 본인 확인 후 깨끗이 비운 재활용품을 넣어요." },
  { title: "포인트 받기", text: `넣는 즉시 포인트가 쌓이고, ${formatPoints(REDEEM_MIN)}P부터 환전할 수 있어요.` },
];

const ITEM_POINTS = [
  { label: "페트병", points: 10 },
  { label: "캔", points: 15 },
  { label: "유리병", points: 20 },
];

function HowToUse() {
  return (
    <div className="card home-card">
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

      <div className="home-rates">
        <p className="home-rates-title">품목별 적립 기준</p>
        <div className="home-rates-grid">
          {ITEM_POINTS.map((item) => (
            <div key={item.label}>
              <span>{item.label}</span>
              <strong>{item.points}P</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
