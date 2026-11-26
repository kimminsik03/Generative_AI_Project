// 환전하기 (옵션 기능, 시뮬레이션)
// 흐름: 열 때 보유 포인트·최소 금액 불러오기 → 금액 입력 → 확인 창 → 서버(/api/redemptions) → 신청 완료 화면
// 서버 쪽 이어지는 곳: Server/redeem.py 의 redeem()
// 실제 돈은 보내지 않고 계좌번호도 받지 않는다. 신청하면 포인트가 바로 차감되고 포인트 내역에 "환전 신청"으로 보인다.
import { useEffect, useState, type SubmitEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useAuth } from "../auth/AuthContext";
import { formatPoints } from "../format";

type RedeemInfo = {
  balance: number;
  min_amount: number;
};

type RedeemResponse = {
  redemption: { id: number; amount: number; status: string; created_at: string };
  balance: number;
};

export default function Redeem() {
  const { user } = useAuth();
  const [info, setInfo] = useState<RedeemInfo | null>(null);
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<RedeemResponse | null>(null);

  // 열 때: 보유 포인트와 최소 금액
  useEffect(() => {
    if (!user) {
      return;
    }
    api<RedeemInfo>("/redemptions/info")
      .then(setInfo)
      .catch((err) => setError(errorMessage(err, "정보를 불러오지 못했습니다.")));
  }, [user]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!info || submitting) {
      return;
    }
    // 화면에서 먼저 확인 (서버도 같은 검사를 다시 한다)
    const value = Number(amount);
    if (!Number.isInteger(value) || value < info.min_amount) {
      setError(`${formatPoints(info.min_amount)}P 이상, 1P 단위로 입력해 주세요.`);
      return;
    }
    if (value > info.balance) {
      setError("보유 포인트보다 많이 신청할 수 없습니다.");
      return;
    }
    if (!window.confirm(`${formatPoints(value)}P를 환전 신청할까요? 신청하면 바로 차감됩니다.`)) {
      return;
    }

    setError("");
    setSubmitting(true); // 버튼 잠금 (두 번 눌러 두 번 신청되는 것 방지)
    try {
      const res = await api<RedeemResponse>("/redemptions", { body: { amount: value } });
      setResult(res);
    } catch (err) {
      setError(errorMessage(err, "환전 신청을 처리하지 못했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  // 신청 완료 화면
  if (result) {
    return (
      <section className="redeem">
        <h1>환전하기</h1>
        <div className="card done">
          <p className="card-title">환전 신청 완료!</p>
          <p className="point-balance">-{formatPoints(result.redemption.amount)} P</p>
          <p className="points-summary">남은 포인트 {formatPoints(result.balance)} P · 상태: {result.redemption.status}</p>
          <div className="card-actions">
            <Link to="/" className="primary-button">
              홈으로
            </Link>
            <Link to="/points" className="secondary-button">
              포인트 내역
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const notEnough = info !== null && info.balance < info.min_amount;

  return (
    <section className="redeem">
      <h1>환전하기</h1>
      {info === null && !error && <p>불러오는 중...</p>}
      {info && (
        <>
          <div className="card">
            <p className="card-title">보유 포인트</p>
            <p className="point-balance">{formatPoints(info.balance)} P</p>
          </div>

          <form className="card auth-form redeem-form" onSubmit={handleSubmit}>
            <label>
              환전할 포인트
              <input
                type="number"
                inputMode="numeric"
                min={info.min_amount}
                max={info.balance}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`${formatPoints(info.min_amount)} 이상`}
                disabled={notEnough}
                required
              />
            </label>
            {!notEnough && (
              <button type="button" className="link-button redeem-all" onClick={() => setAmount(String(info.balance))}>
                전액 입력 ({formatPoints(info.balance)}P)
              </button>
            )}
            {notEnough && (
              <p className="form-error">{formatPoints(info.min_amount)}P 이상 모이면 환전할 수 있어요.</p>
            )}
            {error && <p className="form-error">{error}</p>}
            <button type="submit" disabled={notEnough || submitting}>
              {submitting ? "신청 중..." : "환전 신청"}
            </button>
            <ul className="redeem-notes">
              <li>1P = 1원으로 환전돼요.</li>
              <li>{formatPoints(info.min_amount)}P 이상부터 신청할 수 있어요.</li>
              <li>신청하면 포인트가 바로 차감돼요.</li>
              <li>시연용 기능이라 실제로 입금되지는 않아요.</li>
            </ul>
          </form>
        </>
      )}
      {info === null && error && <p className="form-error">{error}</p>}
    </section>
  );
}
