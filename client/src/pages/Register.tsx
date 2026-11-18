import { useState, type SubmitEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "", passwordConfirm: "", name: "", phone: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  function update(field: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (form.password !== form.passwordConfirm) {
      setError("비밀번호가 서로 다릅니다.");
      return;
    }
    setSubmitting(true);
    try {
      await register({ email: form.email, password: form.password, name: form.name, phone: form.phone });
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "회원가입에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <h1>회원가입</h1>
      <label>
        이메일
        <input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} autoComplete="email" required />
      </label>
      <label>
        비밀번호 (6~72자)
        <input
          type="password"
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          autoComplete="new-password"
          minLength={6}
          maxLength={72}
          required
        />
      </label>
      <label>
        비밀번호 확인
        <input
          type="password"
          value={form.passwordConfirm}
          onChange={(e) => update("passwordConfirm", e.target.value)}
          autoComplete="new-password"
          required
        />
      </label>
      <label>
        이름
        <input
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
          autoComplete="name"
          maxLength={20}
          required
        />
      </label>
      <label>
        전화번호
        <input
          type="tel"
          value={form.phone}
          onChange={(e) => update("phone", e.target.value)}
          placeholder="01012345678"
          inputMode="numeric"
          autoComplete="tel"
          maxLength={13}
          required
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? "가입 중..." : "가입하기"}
      </button>
      <p className="form-footer">
        이미 회원이신가요? <Link to="/login">로그인</Link>
      </p>
    </form>
  );
}
