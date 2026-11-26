
import { useEffect, useRef, useState } from "react";
import { NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Home from "./pages/Home";
import Chat from "./pages/Chat";
import MapPage from "./pages/MapPage";
import MyPage from "./pages/MyPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Recycle from "./pages/Recycle";
import Points from "./pages/Points";
import Account from "./pages/Account";
import Redeem from "./pages/Redeem";
import Faq from "./pages/Faq";
import Terms from "./pages/Terms";
import Notice from "./pages/Notice";
import Footer from "./components/Footer";
import OpenPopup from "./components/OpenPopup";
import logo from "./assets/logo.png";

// "기타" 메뉴 안에 넣을 페이지들
const MORE_LINKS = [
  { to: "/faq", label: "자주 묻는 질문" },
  { to: "/notice", label: "공지사항" },
  { to: "/terms", label: "이용약관" },
];

export default function App() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  // 지금 페이지가 기타 메뉴 안의 페이지면 "기타"를 선택된 색으로
  const moreActive = MORE_LINKS.some((link) => link.to === pathname);
  // 로그인·회원가입 화면이면 "로그인 / 회원가입"을 선택된 색으로
  const authActive = pathname === "/login" || pathname === "/register";

  // 기타 메뉴가 열려 있을 때 바깥을 누르면 닫기
  useEffect(() => {
    if (!moreOpen) {
      return;
    }

    function handleClick(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [moreOpen]);

  function closeMenu() {
    setMenuOpen(false);
    setMoreOpen(false);
  }

  async function handleLogout() {
    await logout();
    closeMenu();
    navigate("/");
  }

  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="logo" onClick={closeMenu}>
          <img src={logo} alt="ReBin" />
        </NavLink>

        <button
          type="button"
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="메뉴 열기"
          aria-expanded={menuOpen}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav className={menuOpen ? "open" : ""}>
          {/* end: "/"는 모든 주소의 앞부분이라, 정확히 홈일 때만 선택 표시 */}
          <NavLink to="/" end onClick={closeMenu}>홈</NavLink>
          <NavLink to="/chat" onClick={closeMenu}>챗봇</NavLink>
          <NavLink to="/map" onClick={closeMenu}>지도</NavLink>
          {!loading && user && (
            <NavLink to="/mypage" onClick={closeMenu}>마이페이지</NavLink>
          )}

          {/* 기타: 누르면 자주 묻는 질문·공지사항·이용약관이 아래로 펼쳐짐 */}
          <div className="nav-more" ref={moreRef}>
            <button
              type="button"
              className={moreActive ? "nav-more-button active" : "nav-more-button"}
              onClick={() => setMoreOpen(!moreOpen)}
              aria-expanded={moreOpen}
            >
              기타
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {moreOpen && (
              <div className="nav-more-list">
                {MORE_LINKS.map((link) => (
                  <NavLink key={link.to} to={link.to} onClick={closeMenu}>
                    {link.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>

          {!loading &&
            (user ? (
              <>
                <span className="user-name">
                  <strong>{user.name}</strong>님
                </span>

                <button
                  type="button"
                  className="link-button"
                  onClick={handleLogout}
                >
                  로그아웃
                </button>
              </>
            ) : (
              <NavLink
                to="/login"
                className={authActive ? "nav-auth active" : "nav-auth"}
                onClick={closeMenu}
              >
                로그인 / 회원가입
              </NavLink>
            ))}
        </nav>
      </header>

      <main className="page">
        {loading ? (
          <p>불러오는 중...</p>
        ) : (
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/mypage" element={<MyPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/recycle" element={<Recycle />} />
            <Route path="/points" element={<Points />} />
            <Route path="/account" element={<Account />} />
            <Route path="/redeem" element={<Redeem />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/notice" element={<Notice />} />
          </Routes>
        )}
      </main>

      <Footer />

      {/* 접속 팝업 "리빈 v1 오픈" (닫기 / 일주일 동안 안 보기) */}
      <OpenPopup />
    </>
  );
}
