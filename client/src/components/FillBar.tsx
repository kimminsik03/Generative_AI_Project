import { FULL_LEVEL } from "../bins";

// 자판기 찬 정도 막대 + "35% 참"
export default function FillBar({ level }: { level: number }) {
  return (
    <div className="fill">
      <div className="fill-bar">
        <div className={level >= FULL_LEVEL ? "fill-value fill-high" : "fill-value"} style={{ width: `${level}%` }} />
      </div>
      <span className="fill-text">{level}% 참</span>
    </div>
  );
}
