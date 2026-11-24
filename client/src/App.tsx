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
import Footer from "./components/Footer";
import logo from "./assets/logo.png"; // 상단 메뉴가 흰 바탕이라 초록 로고 (푸터는 흰 로고)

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
          <img src={logo} alt="ReBin" />
        </NavLink>
        <nav>
          <NavLink to="/chat">챗봇</NavLink>
          <NavLink to="/map">지도</NavLink>
          {/* 로그인 상태 확인 중에는 메뉴가 깜빡이지 않도록 아무것도 안 보여줌 */}
          {!loading &&
            (user ? (
              <>
                <NavLink to="/mypage">마이페이지</NavLink>
                {/* 이름만 크게(strong) 해서 옆의 메뉴 링크와 구별 */}
                <span className="user-name">
                  <strong>{user.name}</strong>님
                </span>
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
            <Route path="/redeem" element={<Redeem />} />
          </Routes>
        )}
      </main>
      <Footer />
    </>
  );
}
