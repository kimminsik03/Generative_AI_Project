import { FULL_LEVEL } from "../bins";

// 자판기 찬 정도 막대 + "35% 참" (showText={false}면 막대만. 홈은 글자를 이름 줄에 따로 씀)
export default function FillBar({ level, showText = true }: { level: number; showText?: boolean }) {
  return (
    <div className="fill">
      <div className="fill-bar">
        <div className={level >= FULL_LEVEL ? "fill-value fill-high" : "fill-value"} style={{ width: `${level}%` }} />
      </div>
      {showText && <span className="fill-text">{level}% 참</span>}
    </div>
  );
}
