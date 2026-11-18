import { useState, type SubmitEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// 내 정보 관리: 이름·전화번호 수정, 비밀번호 변경 (이메일은 변경 불가)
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
      setError(err instanceof Error ? err.message : "내 정보를 수정하지 못했습니다.");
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
      setError(err instanceof Error ? err.message : "비밀번호를 변경하지 못했습니다.");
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
          required
        />
      </label>
      <label>
        새 비밀번호 (6~72자)
        <input
          type="password"
          value={form.next}
          onChange={(e) => update("next", e.target.value)}
          autoComplete="new-password"
          minLength={6}
          maxLength={72}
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
