import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // 프로젝트 루트의 .env를 server와 공용으로 사용 (VITE_ 로 시작하는 값만 client에 노출됨)
  envDir: "..",
  server: {
    // 프록시: 브라우저가 화면 서버(5173)에 보낸 /api 요청을 파이썬 서버(8000)로 대신 전달한다.
    // 그래서 화면 코드는 서버 주소를 몰라도 되고, 모든 API 주소는 /api로 시작한다.
    // 예: 브라우저 → localhost:5173/api/chat → (Vite가 전달) → 127.0.0.1:8000/api/chat → chat.py
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
