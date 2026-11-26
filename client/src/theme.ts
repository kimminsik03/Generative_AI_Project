// 화면 모드 (데이 / 나이트). 마이페이지의 ThemeToggle에서 바꾼다.
// - <html data-theme="dark">이면 styles.css의 나이트 모드 색 변수가 쓰인다. (light는 속성 없음 = 기본 색)
// - 선택은 브라우저(localStorage)에 저장 → 다음에 와도 유지. 서버·DB에는 저장하지 않는다.
// - 페이지가 그려지기 전에 index.html의 작은 스크립트가 같은 키를 읽어 먼저 적용한다 (흰 화면 깜빡임 방지)

export type Theme = "light" | "dark";

const STORAGE_KEY = "rebin-theme"; // index.html의 스크립트와 같은 이름

// 지금 적용된 모드 (index.html이 이미 <html>에 붙여 둔 값을 읽음)
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

// 모드 바꾸기: <html>에 표시하고 브라우저에 저장
export function setTheme(theme: Theme) {
  if (theme === "dark") {
    document.documentElement.dataset.theme = "dark";
  } else {
    delete document.documentElement.dataset.theme;
  }
  // 사생활 보호 모드 등에서는 저장이 막혀 오류가 날 수 있다 → 저장만 건너뛰고 화면은 바꾼다
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // 저장 실패는 무시 (이번 방문 동안만 적용)
  }
}
