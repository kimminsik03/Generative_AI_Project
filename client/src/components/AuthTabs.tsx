import { NavLink } from "react-router-dom";

// 로그인·회원가입 화면 맨 위의 탭 [로그인 | 회원가입]
// 상단 메뉴에는 "로그인 / 회원가입" 하나만 두고, 두 화면은 이 탭으로 오간다.
// NavLink는 지금 주소와 같으면 active 클래스를 붙여 준다 → 선택된 탭 표시
export default function AuthTabs() {
  return (
    <nav className="auth-tabs" aria-label="로그인 또는 회원가입">
      <NavLink to="/login">로그인</NavLink>
      <NavLink to="/register">회원가입</NavLink>
    </nav>
  );
}
