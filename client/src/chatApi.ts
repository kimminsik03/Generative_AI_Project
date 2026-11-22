// 챗봇 화면 전용 도우미: 음성(STT·TTS) 요청, 사진 줄이기.
// 일반 질문은 공용 api() 함수를 쓰고, 여기는 JSON이 아닌 요청(녹음 파일, mp3)만 다룬다.
import { ApiError } from "./api";

const PHOTO_MAX_SIZE = 1024; // 사진 긴 변 최대 px (서버 비용·업로드 속도)
const PHOTO_FILE_MAX = 20 * 1024 * 1024; // 원본 파일 최대 20MB

// api.ts의 api()와 하는 일은 같다: /api 붙이기, 로그인 쿠키 보내기, 오류면 서버의 한국어 문구로 ApiError.
// 차이: api()는 보내고 받는 것을 항상 JSON으로 바꾸지만, 이 함수는 받은 응답을 그대로 돌려준다.
//       그래서 녹음 파일을 보내거나(STT) mp3 파일을 받을(TTS) 수 있다.
async function request(path: string, init: RequestInit): Promise<Response> {
  const res = await fetch(`/api${path}`, { ...init, credentials: "include" });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const detail = data?.detail;
    const message = typeof detail === "string" ? detail : "요청을 처리하지 못했습니다.";
    throw new ApiError(res.status, message);
  }
  return res;
}

// 녹음 파일 → 글자 (6단계 STT). 서버: Server/voice.py speech_to_text()
// 보내는 것: 녹음 파일 / 받는 것: JSON { text: "건전지 어떻게 버려?" }
export async function speechToText(audio: Blob): Promise<string> {
  // OpenAI는 파일 이름 끝(.webm/.mp4)을 보고 형식을 판단하므로 녹음 형식에 맞는 이름을 붙인다 (사파리는 mp4)
  const extension = audio.type.includes("mp4") ? "mp4" : "webm";
  // FormData: 파일을 서버로 보내는 상자 (JSON은 글자만 담을 수 있어서 파일은 이 방식으로 보낸다)
  // "audio"라는 이름이 중요: 서버가 이 이름으로 파일을 찾는다 (voice.py의 audio: UploadFile)
  const form = new FormData();
  form.append("audio", audio, `voice.${extension}`);
  const res = await request("/chat/stt", { method: "POST", body: form });
  const data = (await res.json()) as { text: string };
  return data.text;
}

// 글자 → mp3 (7단계 TTS). 서버: Server/voice.py text_to_speech()
// 보내는 것: JSON { text } / 받는 것: mp3 파일
export async function textToSpeech(text: string): Promise<Blob> {
  const res = await request("/chat/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  // 받는 게 JSON이 아니라 파일이므로 res.json() 대신 res.blob() (Blob = 브라우저 안의 파일 덩어리)
  return res.blob();
}

// 사진을 긴 변 1024px 이하 jpg로 줄여서 data URL로 돌려준다.
export async function resizeImage(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("jpg, png, webp 사진만 올릴 수 있어요.");
  }
  if (file.size > PHOTO_FILE_MAX) {
    throw new Error("사진 파일이 너무 커요. (최대 20MB)");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("사진을 처리하지 못했어요.");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
