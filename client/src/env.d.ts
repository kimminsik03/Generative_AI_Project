/// <reference types="vite/client" />

// 루트 .env 의 VITE_ 변수 타입 (브라우저에 노출되는 값만)
interface ImportMetaEnv {
  readonly VITE_NAVER_MAP_CLIENT_ID: string; // 네이버 지도 Web Dynamic Map Client ID
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
