
import { useState } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router-dom";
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
import logo from "./assets/logo.png";

export default function App() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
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
          <NavLink to="/chat" onClick={closeMenu}>챗봇</NavLink>
          <NavLink to="/map" onClick={closeMenu}>지도</NavLink>
          <NavLink to="/faq" onClick={closeMenu}>자주 묻는 질문</NavLink>
          <NavLink to="/notice" onClick={closeMenu}>공지사항</NavLink>
          <NavLink to="/terms" onClick={closeMenu}>이용약관</NavLink>

          {!loading &&
            (user ? (
              <>
                <NavLink to="/mypage" onClick={closeMenu}>마이페이지</NavLink>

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
              <>
                <NavLink to="/login" onClick={closeMenu}>로그인</NavLink>
                <NavLink to="/register" onClick={closeMenu}>회원가입</NavLink>
              </>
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
    </>
  );
}
