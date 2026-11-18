import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// 01012345678 → 010-1234-5678 (화면 표시용)
function formatPhone(phone: string) {
  return phone.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1-$2-$3");
}

export default function Mypage() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="mypage">
      <h1>마이페이지</h1>
      <div className="card">
        <dl className="profile">
          <dt>이름</dt>
          <dd>{user.name}</dd>
          <dt>이메일</dt>
          <dd>{user.email}</dd>
          <dt>전화번호</dt>
          <dd>{formatPhone(user.phone)}</dd>
        </dl>
        <div className="card-actions">
          <Link to="/account" className="secondary-button">
            내 정보 관리
          </Link>
          <Link to="/points" className="secondary-button">
            포인트 내역
          </Link>
        </div>
      </div>
    </section>
  );
}
