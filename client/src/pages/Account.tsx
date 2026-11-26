import { useState, type SubmitEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { PASSWORD_MAX, PASSWORD_MIN, useAuth } from "../auth/AuthContext";
import { errorMessage } from "../api";

// 내 정보 관리: 이름·전화번호 수정, 비밀번호 변경 (이메일은 변경 불가), 회원 탈퇴
export default function Account() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="account">
      <h1>내 정보 관리</h1>
      <ProfileForm />
      <PasswordForm />
      <WithdrawForm />
      <Link to="/mypage">마이페이지로</Link>
    </section>
  );
}

function ProfileForm() {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");
    setSubmitting(true);
    try {
      await updateProfile(name, phone);
      setMessage("내 정보가 수정되었습니다.");
    } catch (err) {
      setError(errorMessage(err, "내 정보를 수정하지 못했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="card auth-form account-form" onSubmit={handleSubmit}>
      <p className="card-title">기본 정보</p>
      <label>
        이메일 (변경 불가)
        <input value={user?.email ?? ""} disabled />
      </label>
      <label>
        이름
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={20} required />
      </label>
      <label>
        전화번호
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="01012345678"
          inputMode="numeric"
          autoComplete="tel"
          maxLength={13}
          required
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="form-success">{message}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? "저장 중..." : "저장"}
      </button>
    </form>
  );
}

function PasswordForm() {
  const { changePassword } = useAuth();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setError("");
    if (form.next !== form.confirm) {
      setError("새 비밀번호가 서로 다릅니다.");
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(form.current, form.next);
      setForm({ current: "", next: "", confirm: "" });
      setMessage("비밀번호가 변경되었습니다.");
    } catch (err) {
      setError(errorMessage(err, "비밀번호를 변경하지 못했습니다."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="card auth-form account-form" onSubmit={handleSubmit}>
      <p className="card-title">비밀번호 변경</p>
      <label>
        현재 비밀번호
        <input
          type="password"
          value={form.current}
          onChange={(e) => update("current", e.target.value)}
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          required
        />
      </label>
      <label>
        새 비밀번호 (6자 이상)
        <input
          type="password"
          value={form.next}
          onChange={(e) => update("next", e.target.value)}
          autoComplete="new-password"
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          required
        />
      </label>
      <label>
        새 비밀번호 확인
        <input
          type="password"
          value={form.confirm}
          onChange={(e) => update("confirm", e.target.value)}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          required
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      {message && <p className="form-success">{message}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? "변경 중..." : "비밀번호 변경"}
      </button>
    </form>
  );
}

// 회원 탈퇴 (11/26): 비밀번호 + "확인했어요" 체크 + 확인 창 → 서버 DELETE /api/auth/me
// 계정을 지우면 포인트·적립·환전·챗봇 대화가 DB에서 같이 지워진다 (cascade, 되돌릴 수 없음)
function WithdrawForm() {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!window.confirm("정말 탈퇴할까요? 포인트와 모든 기록이 삭제되고 되돌릴 수 없어요.")) {
      return;
    }
    setSubmitting(true);
    try {
      await deleteAccount(password);
      window.alert("탈퇴가 완료되었어요. 그동안 이용해 주셔서 감사합니다.");
      navigate("/", { replace: true });
    } catch (err) {
      setError(errorMessage(err, "탈퇴를 처리하지 못했습니다."));
      setSubmitting(false);
    }
  }

  return (
    <form className="card auth-form account-form withdraw-form" onSubmit={handleSubmit}>
      <p className="card-title">회원 탈퇴</p>
      <ul className="withdraw-notes">
        <li>보유 포인트, 적립·환전 내역, 리빈봇 대화가 모두 삭제돼요.</li>
        <li>삭제된 정보는 되돌릴 수 없어요.</li>
      </ul>
      <label>
        비밀번호 확인
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          required
        />
      </label>
      <label className="withdraw-agree">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        위 내용을 확인했어요
      </label>
      {error && <p className="form-error">{error}</p>}
      <button type="submit" className="danger-button" disabled={!agreed || !password || submitting}>
        {submitting ? "탈퇴 처리 중..." : "회원 탈퇴"}
      </button>
    </form>
  );
}
