// 선으로 그린 아이콘 (이모지 대신). 색은 글자색(currentColor)을 따라가므로 CSS의 color로 바꾼다.
// 사용 예: <Icon name="mic" />   크기 바꾸기: <Icon name="mic" size={16} />
// 새 아이콘은 PATHS에 24x24 칸 기준 모양을 추가하면 된다.
import type { ReactNode } from "react";

type IconName = "mic" | "stop" | "camera" | "speaker";

const PATHS: Record<IconName, ReactNode> = {
  // 마이크: 몸통(둥근 막대) + 받침 곡선 + 기둥
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
    </>
  ),
  // 멈추기: 둥근 네모 (채움)
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" />,
  // 카메라: 몸통 + 렌즈
  camera: (
    <>
      <path d="M4 8.5h3.2l1.8-2.5h6l1.8 2.5H20v10H4z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </>
  ),
  // 스피커: 본체 + 소리 물결 2개
  speaker: (
    <>
      <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" />
      <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />
      <path d="M18 7a7 7 0 0 1 0 10" />
    </>
  ),
};

export default function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
