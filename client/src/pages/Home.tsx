import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";
import { fetchNearbyBins, type NearbyBin } from "../bins";
import FillBar from "../components/FillBar";
import logo from "../assets/logo.png";
import { formatDistance, formatPoints } from "../format";

type PointsResponse = {
  balance: number;
};

export default function Home() {
  return (
    <section className="home">
      <div className="home-header">
        <h1 className="brand">
          <img src={logo} alt="ReBin" />
        </h1>
        <Link to="/recycle" className="primary-button">
          인증
        </Link>
      </div>
      <PointCard />
      <NearbyBins />
    </section>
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
      <p className="card-title">{user.name}님의 보유 포인트</p>
      {error ? (
        <p className="form-error">{error}</p>
      ) : (
        <p className="point-balance">{balance === null ? "..." : `${formatPoints(balance)} P`}</p>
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
      {!error && bins === null && <p className="card-empty">불러오는 중...</p>}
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
