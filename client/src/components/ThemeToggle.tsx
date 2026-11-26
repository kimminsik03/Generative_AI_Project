import { useState } from "react";
import { getTheme, setTheme, type Theme } from "../theme";

const OPTIONS: { value: Theme; label: string }[] = [
  { value: "light", label: "데이" },
  { value: "dark", label: "나이트" },
];

// 푸터의 화면 모드 선택 [데이 | 나이트] (11/26 마이페이지에서 푸터로 옮김 → 비로그인도 사용 가능)
// 누르면 바로 사이트 전체 색이 바뀐다 (theme.ts → <html data-theme> → styles.css 색 변수)
export default function ThemeToggle() {
  const [theme, setThemeState] = useState<Theme>(getTheme);

  function choose(value: Theme) {
    setTheme(value);
    setThemeState(value);
  }

  return (
    <div className="theme-toggle" role="radiogroup" aria-label="화면 모드">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={theme === option.value}
          className={theme === option.value ? "active" : ""}
          onClick={() => choose(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
