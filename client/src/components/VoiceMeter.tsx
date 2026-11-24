// 녹음 중 소리 막대 + 시간 (챗봇 6단계 음성 입력)
// 마이크 소리(stream)를 분석기(AnalyserNode)에 연결해서, 1초에 약 60번 소리 크기를 읽어 막대 높이를 바꾼다.
// 막대가 움직이면 마이크가 소리를 받고 있다는 뜻. (말을 정확히 알아들었는지는 녹음 후 입력창 글자로 확인)
//
//   마이크 stream ─┬─▶ MediaRecorder (Chat.tsx: 녹음 → 서버 STT)
//                  └─▶ AnalyserNode (여기: 소리 크기 → 막대)
//
// 화면을 자주 다시 그리지 않도록 state 대신 ref로 막대(span)의 style만 직접 바꾼다.
import { useEffect, useRef } from "react";

const BAR_COUNT = 21; // 막대 개수 (홀수: 가운데 막대 하나를 기준으로 좌우 대칭)
const MIN_SCALE = 0.08; // 조용할 때 막대 높이 (0이면 안 보이므로 조금 남김)
const GAIN = 1.5; // 말소리가 작게 잡혀도 막대가 잘 움직이도록 키우는 배율

function formatTime(ms: number) {
  const seconds = Math.min(Math.floor(ms / 1000), 99);
  return `0:${String(seconds).padStart(2, "0")}`;
}

export default function VoiceMeter({ stream, maxMs }: { stream: MediaStream; maxMs: number }) {
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const timeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    // (가) 소리 분석 준비. 스피커(destination)에는 연결하지 않는다 → 내 목소리가 다시 들리지 않음
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256; // 소리를 128개 높낮이 칸으로 나눠서 봄
    analyser.smoothingTimeConstant = 0.7; // 막대가 덜 떨리게 부드럽게
    source.connect(analyser);
    context.resume().catch(() => {});

    const levels = new Uint8Array(analyser.frequencyBinCount); // 칸마다 0~255 크기
    const startedAt = performance.now();
    const center = Math.floor(BAR_COUNT / 2);
    let frame = 0;

    // (나) 매 화면 갱신마다: 소리 크기 읽기 → 막대 높이, 시간 글자 바꾸기
    function draw() {
      analyser.getByteFrequencyData(levels);
      barsRef.current.forEach((bar, i) => {
        if (!bar) {
          return;
        }
        // 가운데 막대 = 낮은 소리(목소리가 가장 큰 곳), 바깥으로 갈수록 높은 소리 → 가운데에서 퍼지는 모양
        const bin = 1 + Math.abs(i - center) * 2;
        const value = Math.min(1, (levels[bin] / 255) * GAIN);
        bar.style.transform = `scaleY(${Math.max(MIN_SCALE, value)})`;
      });
      if (timeRef.current) {
        timeRef.current.textContent = `${formatTime(performance.now() - startedAt)} / ${formatTime(maxMs)}`;
      }
      frame = requestAnimationFrame(draw);
    }
    draw();

    // (다) 녹음이 끝나 이 화면이 사라질 때: 그리기 멈추고 분석기 정리 (마이크 끄기는 Chat.tsx가 함)
    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      context.close().catch(() => {});
    };
  }, [stream, maxMs]);

  return (
    <div className="voice-meter" role="status" aria-label="녹음 중">
      <span className="voice-bars" aria-hidden="true">
        {Array.from({ length: BAR_COUNT }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              barsRef.current[i] = el;
            }}
          />
        ))}
      </span>
      <span className="voice-label">듣고 있어요</span>
      <span className="voice-time" ref={timeRef}>
        {formatTime(0)} / {formatTime(maxMs)}
      </span>
    </div>
  );
}
