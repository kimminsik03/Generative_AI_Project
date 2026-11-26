// 서버(/api) 호출 공용 함수. Supabase는 서버에서만 쓰고, 화면은 항상 이 함수로 /api 에 요청한다.
// 사용 예: const data = await api<{ balance: number }>("/points");      ← GET
//          await api("/chat", { body: { message: "안녕" } });           ← body가 있으면 POST

// 서버가 오류(400, 401, 503 등)를 돌려줬을 때 던지는 오류.
// message에는 서버가 보낸 한국어 안내 문구가 들어 있어서 화면에 그대로 보여주면 된다.
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// catch로 받은 오류 → 화면에 보여줄 문구. 서버 오류(ApiError)면 서버가 보낸 한국어 문구, 그 밖이면 fallback
// 사용 예: catch (err) { setError(errorMessage(err, "로그인에 실패했습니다.")); }
export function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

// 가장 기본이 되는 요청 함수: /api 붙이기, 로그인 쿠키 보내기, 연결 실패·서버 오류를 한국어 ApiError로.
// 받은 응답(Response)을 그대로 돌려준다 → JSON이 아닌 요청(녹음 파일 보내기, mp3 받기)도 쓸 수 있다 (chatApi.ts)
// 보통은 아래 api()를 쓴다.
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  // fetch: 브라우저가 서버에 요청을 보내는 기본 함수. 답이 올 때까지 await로 기다린다
  // "/api/..." 요청은 Vite(vite.config.ts의 proxy)가 8000번 파이썬 서버로 넘겨준다
  let res: Response;
  try {
    // credentials: 로그인 쿠키(httpOnly) 같이 보내기 → 서버가 이걸로 누구인지 확인
    res = await fetch(`/api${path}`, { ...init, credentials: "include" });
  } catch {
    // 서버가 꺼져 있거나 인터넷이 끊기면 fetch가 "Failed to fetch"(영어)를 던진다 → 한국어 문구로 바꿈
    throw new ApiError(0, "서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
  }

  // res.ok: 성공(200번대)이면 true. 실패면 서버가 보낸 detail(한국어 문구)을 담아 오류를 던진다
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const detail = data?.detail;
    const message = typeof detail === "string" ? detail : "요청을 처리하지 못했습니다.";
    throw new ApiError(res.status, message);
  }
  return res;
}

// JSON을 보내고 JSON을 받는 일반 요청
// path: "/chat"처럼 /api 뒤의 주소
// <T>: 서버가 돌려줄 값의 모양 (예: api<ChatResponse>(...)이면 결과가 ChatResponse 모양)
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await apiFetch(path, {
    method: options.method ?? (options.body ? "POST" : "GET"), // 방식을 안 정했으면 body 유무로 결정
    headers: options.body ? { "Content-Type": "application/json" } : undefined, // "보내는 내용은 JSON이에요"
    body: options.body ? JSON.stringify(options.body) : undefined, // 객체 → JSON 글자 (undefined인 칸은 빠짐)
  });
  // 서버의 답(JSON 글자)을 다시 객체로 바꾼다. JSON이 아니면 null
  const data = await res.json().catch(() => null);
  return data as T;
}
