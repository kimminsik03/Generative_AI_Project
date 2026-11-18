// 서버(/api) 호출 공용 함수. Supabase는 서버에서만 쓰고, 화면은 항상 이 함수로 /api 에 요청한다.

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: "include", // 로그인 쿠키(httpOnly) 같이 보내기
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.detail;
    const message = typeof detail === "string" ? detail : "요청을 처리하지 못했습니다.";
    throw new ApiError(res.status, message);
  }
  return data as T;
}
