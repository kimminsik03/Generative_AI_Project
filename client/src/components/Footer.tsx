// 모든 페이지 아래에 나오는 푸터 (App.tsx에서 <main> 다음에 넣음)
// 위: 서비스 소개 + 메뉴 묶음 / 아래: 약관·개인정보 처리방침 링크 + 저작권
// 자주하는 질문(/faq), 약관(/terms), 공지사항(/notice)은 팀원이 만드는 페이지
import { Link } from "react-router-dom";
import logoWhite from "../assets/logo-white.png";

const COLUMNS = [
  {
    title: "서비스",
    links: [
      { to: "/", label: "홈" },
      { to: "/recycle", label: "인증하고 적립하기" },
      { to: "/map", label: "자판기 지도" },
      { to: "/chat", label: "리빈봇 (AI 챗봇)" },
    ],
  },
  {
    title: "내 계정",
    links: [
      { to: "/mypage", label: "마이페이지" },
      { to: "/points", label: "포인트 내역" },
      { to: "/account", label: "내 정보 관리" },
    ],
  },
  {
    title: "도움말",
    links: [
      { to: "/faq", label: "자주하는 질문" },
      { to: "/notice", label: "공지사항" },
      { to: "/chat", label: "분리배출 물어보기" },
    ],
  },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-top">
          <div className="footer-about">
            <Link to="/" className="footer-brand">
              <img src={logoWhite} alt="ReBin" />
            </Link>
            <p>
              페트병 자판기 위치와 찬 정도를 확인하고,
              <br />
              재활용으로 포인트를 쌓는 웹사이트
            </p>
            <p className="footer-note">실제 자판기와 연동하지 않는 학교 프로젝트입니다.</p>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column.title} className="footer-column" aria-label={column.title}>
              <p className="footer-title">{column.title}</p>
              <ul>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="footer-bottom">
          <nav className="footer-policies" aria-label="약관 및 정책">
            <Link to="/terms#privacy" className="footer-strong">
              개인정보 처리방침
            </Link>
            <span aria-hidden="true">|</span>
            <Link to="/terms">이용약관</Link>
          </nav>
          <p>© {year} ReBin (민식 · 석민). All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
