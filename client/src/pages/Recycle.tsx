import { useEffect, useState, type SubmitEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useAuth } from "../auth/AuthContext";
import { fetchNearbyBins, type NearbyBin } from "../bins";
import FillBar from "../components/FillBar";
import { formatDistance, formatPoints, ITEM_LABELS } from "../format";

// 인증 흐름: 자판기 선택 → 본인 확인 → 품목·개수 입력(투입) → 적립 완료
type Step = "bin" | "confirm" | "deposit" | "done";

type RecycleInfo = {
  points: Record<string, number>;
  max_quantity: number;
  daily_limit: number;
  today_count: number;
};

type RecycleResult = {
  points_earned: number;
  balance: number;
  bin_name: string;
  fill_level: number;
  today_count: number;
  daily_limit: number;
};

const BIN_LIST_SIZE = 10;

// 01012345678 → 010-****-5678
function maskPhone(phone: string) {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, "$1-****-$2");
}

export default function Recycle() {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>("bin");
  const [info, setInfo] = useState<RecycleInfo | null>(null);
  const [bins, setBins] = useState<NearbyBin[] | null>(null);
  const [bin, setBin] = useState<NearbyBin | null>(null);
  const [itemType, setItemType] = useState("pet");
  const [quantity, setQuantity] = useState(1);
  const [result, setResult] = useState<RecycleResult | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) {
      return;
    }
    api<RecycleInfo>("/recycle/info")
      .then(setInfo)
      .catch((err) => setError(errorMessage(err, "정보를 불러오지 못했습니다.")));
    fetchNearbyBins(BIN_LIST_SIZE)
      .then(setBins)
      .catch((err) => setError(errorMessage(err, "자판기 정보를 불러오지 못했습니다.")));
  }, [user]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const limitReached = info !== null && info.today_count >= info.daily_limit;

  function selectBin(selected: NearbyBin) {
    setBin(selected);
    // 그 자판기가 받는 품목 중 첫 번째를 기본 선택 (예: 페트병만 받는 곳이면 페트병)
    setItemType(selected.accepts[0] ?? "pet");
    setError("");
    setStep("confirm");
  }

  async function handleDeposit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();//페이지 새로고침 방지
    if (!bin) {
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const res = await api<RecycleResult>("/recycle", {
        body: { bin_id: bin.id, item_type: itemType, quantity },
      });
      setResult(res);
      setInfo((prev) => (prev ? { ...prev, today_count: res.today_count } : prev));
      setStep("done");
    } catch (err) {
      setError(errorMessage(err, "인증에 실패했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  function restart() {
    setBin(null);
    setItemType("pet");
    setQuantity(1);
    setResult(null);
    setError("");
    setStep("bin");
    fetchNearbyBins(BIN_LIST_SIZE)
      .then(setBins)
      .catch(() => {});
  }

  return (
    <section className="recycle">
      <h1>인증</h1>
      <ol className="steps">
        <li className={step === "bin" ? "active" : ""}>자판기 선택</li>
        <li className={step === "confirm" ? "active" : ""}>본인 확인</li>
        <li className={step === "deposit" ? "active" : ""}>투입</li>
        <li className={step === "done" ? "active" : ""}>완료</li>
      </ol>

      {info && (
        <p className="today-count">
          오늘 인증 {info.today_count} / {info.daily_limit}회
        </p>
      )}
      {error && <p className="form-error">{error}</p>}

      {/* 1. 자판기 선택 */}
      {step === "bin" && (
        <div className="card">
          <p className="card-title">이용할 자판기를 선택하세요</p>
          {limitReached && <p className="form-error">오늘 인증 횟수를 모두 사용했습니다. 내일 다시 이용해 주세요.</p>}
          {bins === null && <p className="card-empty">불러오는 중...</p>}
          {bins !== null && bins.length === 0 && <p className="card-empty">등록된 자판기가 없습니다.</p>}
          {bins !== null && bins.length > 0 && (
            <ul className="bin-list">
              {bins.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    className="bin-select"
                    onClick={() => selectBin(b)}
                    disabled={limitReached || b.fill_level >= 100 || !b.open_now}
                  >
                    <div className="bin-info">
                      <span className="bin-name">{b.name}</span>
                      {b.distance_km !== null && <span className="bin-distance">{formatDistance(b.distance_km)}</span>}
                    </div>
                    {/* 운영 정보 (11/26): 운영 종료면 고를 수 없음. 서버도 같은 검사를 한다 */}
                    <p className="bin-meta">
                      <span className={b.open_now ? "bin-open" : "bin-closed"}>{b.open_now ? "운영 중" : "운영 종료"}</span>
                      {b.hours} · {b.accepts.map((t) => ITEM_LABELS[t] ?? t).join("·")} · 1인당 하루 {b.daily_limit}개
                    </p>
                    <FillBar level={b.fill_level} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 2. 본인 확인 (넣기 전에 누구인지 인증) */}
      {step === "confirm" && bin && (
        <div className="card">
          <p className="card-title">본인 확인</p>
          <p>
            <strong>{bin.name}</strong> 자판기에서 아래 회원으로 인증합니다.
          </p>
          <dl className="profile">
            <dt>이름</dt>
            <dd>{user.name}</dd>
            <dt>전화번호</dt>
            <dd>{maskPhone(user.phone)}</dd>
          </dl>
          <div className="card-actions">
            <button type="button" className="primary-button" onClick={() => setStep("deposit")}>
              본인이 맞습니다
            </button>
            <button type="button" className="secondary-button" onClick={() => setStep("bin")}>
              자판기 다시 선택
            </button>
          </div>
        </div>
      )}

      {/* 3. 투입 (품목·개수 입력으로 시뮬레이션) */}
      {step === "deposit" && bin && info && (
        <form className="card" onSubmit={handleDeposit}>
          <p className="card-title">무엇을 넣으셨나요?</p>
          <div className="item-options">
            {/* 이 자판기가 받는 품목만 보여 준다 (예: 페트병만 받는 곳이면 캔은 안 보임) */}
            {Object.entries(info.points)
              .filter(([type]) => bin.accepts.includes(type))
              .map(([type, point]) => (
                <label key={type} className={itemType === type ? "item-option selected" : "item-option"}>
                  <input
                    type="radio"
                    name="item_type"
                    value={type}
                    checked={itemType === type}
                    onChange={() => setItemType(type)}
                  />
                  <span>{ITEM_LABELS[type] ?? type}</span>
                  <small>{point}P / 개</small>
                </label>
              ))}
          </div>
          <label className="quantity">
            개수
            <input
              type="number"
              min={1}
              max={info.max_quantity}
              step={1}
              value={quantity > 0 ? quantity : ""}
              onChange={(e) => setQuantity(Math.floor(Number(e.target.value)) || 0)}
              required
            />
          </label>
          <p className="bin-meta">이 자판기는 1인당 하루 {bin.daily_limit}개까지 넣을 수 있어요.</p>
          <p className="expected-points">
            적립 예정: <strong>{formatPoints((info.points[itemType] ?? 0) * (quantity > 0 ? quantity : 0))} P</strong>
          </p>
          <div className="card-actions">
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? "적립 중..." : "투입 완료"}
            </button>
            <button type="button" className="secondary-button" onClick={() => setStep("confirm")}>
              이전
            </button>
          </div>
        </form>
      )}

      {/* 4. 완료 */}
      {step === "done" && result && (
        <div className="card done">
          <p className="card-title">적립 완료!</p>
          <p className="point-balance">+{formatPoints(result.points_earned)} P</p>
          <p>
            {result.bin_name} · 보유 포인트 <strong>{formatPoints(result.balance)} P</strong>
          </p>
          <div className="card-actions">
            <Link to="/" className="primary-button">
              홈으로
            </Link>
            <Link to="/points" className="secondary-button">
              포인트 내역
            </Link>
            {result.today_count < result.daily_limit && (
              <button type="button" className="secondary-button" onClick={restart}>
                한 번 더 인증
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
