// 모든 페이지 아래에 나오는 푸터 (App.tsx에서 <main> 다음에 넣음)
// 위: 서비스 소개 + 메뉴 묶음 / 아래: 약관·개인정보 처리방침 링크 + 저작권
// 자주하는 질문(/faq), 약관(/terms), 공지사항(/notice)은 팀원이 만드는 페이지
import { Link } from "react-router-dom";
import logoWhite from "../assets/logo-white.png";
import ThemeToggle from "./ThemeToggle";

// 팀장 GitHub 프로필 (저장소는 Private라 프로필로 연결). 새 창으로 열림
const GITHUB_URL = "https://github.com/kimminsik03";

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
            <p className="footer-note">
              실제 자판기와 연동하지 않는 학교 프로젝트입니다.
            </p>
            {/* GitHub 아이콘 링크 + 화면 모드(데이/나이트) */}
            <div className="footer-tools">
              {/* GitHub 아이콘: GitHub 공식 마크 모양 SVG, currentColor라 푸터 글자색을 따라감 */}
              <a
                href={GITHUB_URL}
                className="footer-github"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub (새 창)"
              >
                <svg
                  viewBox="0 0 16 16"
                  width="28"
                  height="28"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                </svg>
              </a>
              <ThemeToggle />
            </div>
          </div>

          {COLUMNS.map((column) => (
            <nav
              key={column.title}
              className="footer-column"
              aria-label={column.title}
            >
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
