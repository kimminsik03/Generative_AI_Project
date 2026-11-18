import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // 프로젝트 루트의 .env를 server와 공용으로 사용 (VITE_ 로 시작하는 값만 client에 노출됨)
  envDir: "..",
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});