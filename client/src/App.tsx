import { NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Home from "./pages/Home";
import Chat from "./pages/Chat";
import MapPage from "./pages/MapPage";
import MyPage from "./pages/MyPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ComingSoon from "./pages/ComingSoon";
import Recycle from "./pages/Recycle";
import Points from "./pages/Points";
import Account from "./pages/Account";
import Footer from "./components/Footer";
import logoWhite from "./assets/logo-white.png";

export default function App() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="logo">
          <img src={logoWhite} alt="ReBin" />
        </NavLink>
        <nav>
          <NavLink to="/chat">챗봇</NavLink>
          <NavLink to="/map">지도</NavLink>
          {/* 로그인 상태 확인 중에는 메뉴가 깜빡이지 않도록 아무것도 안 보여줌 */}
          {!loading &&
            (user ? (
              <>
                <NavLink to="/mypage">마이페이지</NavLink>
                <span className="user-name">{user.name}님</span>
                <button type="button" className="link-button" onClick={handleLogout}>
                  로그아웃
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login">로그인</NavLink>
                <NavLink to="/register">회원가입</NavLink>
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
            <Route path="/redeem" element={<ComingSoon title="환전하기" />} />
          </Routes>
        )}
      </main>
      <Footer />
    </>
  );
}
