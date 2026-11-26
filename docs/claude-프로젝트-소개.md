# ReBin 프로젝트 소개 (Claude에게 주는 자료)

> **석민 님 사용법:** 웹 claude.ai에서 새 대화를 시작할 때 채팅창의 **+ 버튼 → 파일 업로드**로 이 파일(`D:\Generative_AI_Project\docs\claude-프로젝트-소개.md`)을 첨부하고, 하고 싶은 작업과 관련 파일 내용을 붙여넣으세요.
> 파일 탐색기에서 이 파일을 채팅창으로 끌어다 놓아도 됩니다.
> 이 파일에는 키 값이 없어서 Claude에 올려도 안전합니다. `.env` 내용은 절대 붙여넣지 마세요.
> 팀장이 기능을 추가하면 이 파일도 같이 갱신합니다. 작업 전에 `git pull`로 최신본을 받으세요.

---

## 나에 대해 (Claude에게)

- 나는 2인 팀 웹 프로젝트 **ReBin(리빈)** 의 **팀원 석민**이다. React와 TypeScript는 처음이다.
- 코드를 줄 때는 **어느 파일의 어디에** 넣는지 같이 알려주고, 처음 나오는 문법은 짧게 설명해 달라.
- 내가 보여주지 않은 파일의 내용을 추측해서 고치지 말고, 필요하면 그 파일을 보여 달라고 말해 달라.
- 마감: 제출 2026-12-15(화), 시연은 로컬(팀장 노트북). 팀장 **민식**이 서버와 핵심 기능, 내가(석민) 지도·자판기 자료·메뉴 페이지를 맡는다.

## 프로젝트 개요

재활용 웹사이트. 페트병 자판기 위치와 찬 정도를 지도에서 보고, 자판기 앞에서 인증해 포인트를 쌓고, 분리배출 방법은 AI 챗봇에게 묻는다.
실제 자판기와 연동하지 않으며 찬 정도·인증·환전은 모두 **시뮬레이션**이다.

| 구분 | 기술 | 주소 |
|---|---|---|
| 화면 (`client/`) | React 19, TypeScript, Vite 8, react-router-dom | http://localhost:5173 |
| 서버 (`Server/`) | Python 3.12, FastAPI | http://127.0.0.1:8000 |
| DB · 로그인 | Supabase (PostgreSQL + Auth). **서버에서만** 사용 | |
| 챗봇 | OpenAI API (채팅·사진·음성) + RAG(LangChain·Chroma로 환경부 지침 검색), 팀장 담당 | |
| 지도 | 네이버 지도 Web Dynamic Map | |

- `npm run dev` 한 번으로 서버와 화면이 같이 켜진다. Vite가 `/api` 요청을 8000번 서버로 넘겨준다.
- 환경변수는 최상위 `.env` 하나를 서버와 화면이 같이 쓴다. 화면에서는 `VITE_`로 시작하는 값만 보인다.
- 개발 환경은 Windows, VS Code.

## 진행 상황 (2026-11-24 기준)

| 기능 | 상태 | 담당 |
|---|:-:|:-:|
| 회원가입 · 로그인 · 로그아웃 | ✅ | 민식 |
| 홈 (보유 포인트, 가까운 자판기 3곳) | ✅ | 민식 |
| 자판기 인증 → 포인트 적립 `/recycle` | ✅ | 민식 |
| 포인트 내역 `/points` | ✅ | 민식 |
| 내 정보 관리 `/account` (이름·전화번호·비밀번호) | ✅ | 민식 |
| 자판기 자료 (인천 58곳, `data_collection/incheon_bins.json`) | ✅ | **나(석민)** |
| 햄버거 메뉴, 자주하는 질문 `/faq`, 약관 `/terms`, 공지사항 `/notice`(옵션) | ⬜ | **나(석민)** |
| 지도 `/map` | ✅ | **나(석민)** |
| 회원 탈퇴 (`DELETE /api/auth/me`) | ✅ (11/26 팀장이 구현) | 민식 |
| 챗봇 `/chat` (대화 기록 10개, 사진 질문, 음성 입력·듣기, 환경부 지침 기반 답변 RAG) | ✅ | 민식 |
| 환전 `/redeem` (1,000P 이상, 즉시 차감) | ✅ | 민식 |
| 디자인 (흰 카드 + 회색 점 무늬 바탕, 초록은 포인트로만) | ✅ 11/24 | 민식 |
| 지도 데이터를 서버 `/api/bins`로 연결 | ✅ (11/26, DB에 58곳 넣음) | 민식 |

## 파일 구조

```
Generative_AI_Project/
├── .env                   비밀 키 (git에 안 올라감. 내용을 Claude에 붙여넣지 말 것)
├── package.json           npm run dev / stop
├── client/
│   ├── index.html         네이버 지도 스크립트를 여기서 이미 불러옴
│   └── src/
│       ├── main.tsx       시작점 (AuthProvider, BrowserRouter로 App을 감쌈)
│       ├── App.tsx        상단 메뉴(<header>) + 주소별 페이지 연결(<Routes>)
│       ├── api.ts         서버 요청 함수 api()
│       ├── auth/          로그인 상태 (AuthContext.ts의 useAuth, AuthProvider.tsx)
│       ├── bins.ts        내 위치 구하기(getPosition) + 가까운 자판기 요청
│       ├── chatApi.ts     챗봇 전용: 음성(STT·TTS) 요청, 사진 줄이기
│       ├── format.ts      숫자·날짜 표시 형식
│       ├── components/FillBar.tsx   찬 정도 막대
│       ├── components/Icon.tsx      선 아이콘 (mic·stop·camera·speaker). 이모지 대신 사용
│       ├── components/VoiceMeter.tsx 녹음 중 소리 막대 (챗봇)
│       ├── components/Footer.tsx    모든 페이지 아래 푸터 (자주하는 질문·약관·공지사항 링크 포함)
│       ├── styles.css     모든 스타일. 맨 위에 색 변수 (.card = 흰 카드 + 그림자)
│       └── pages/         Home, Login, Register, MyPage, Account, Recycle, Points,
│                          Redeem(환전), Chat(챗봇), MapPage(지도)
└── Server/
    ├── main.py            라우터 등록 (auth, points, bins, recycle, redeem, chat, voice)
    ├── db.py              Supabase 연결 (supabase 관리자 클라이언트)
    ├── auth.py            /api/auth/* 가입·로그인·내 정보, get_current_user, get_optional_user
    ├── points.py          /api/points
    ├── bins.py            /api/bins (지도 전체, 찬 정도 시뮬레이션), /api/bins/nearby
    ├── recycle.py         /api/recycle
    ├── redeem.py          /api/redemptions 환전
    ├── ai.py              OpenAI 연결, 모델 이름
    ├── chat.py            /api/chat/* 챗봇 질문·사진·대화 기록
    ├── voice.py           /api/chat/stt, /api/chat/tts 음성
    ├── guest_limit.py     비로그인 사용자 하루 횟수 제한
    ├── rag.py             챗봇 RAG 검색 (환경부 지침)
    ├── build_rag_db.py    RAG용 벡터 DB 만들기 (팀장이 실행)
    ├── rag_data/          RAG 자료 (환경부 분리배출 지침을 품목별로 정리)
    ├── load_bins.py       인천 자판기 58곳을 DB에 넣기 (한 번만)
    └── seed_dev.py        테스트 회원 넣기/지우기
```

## 꼭 지킬 규칙

1. **화면(client)에서 Supabase를 직접 쓰지 않는다.** supabase-js를 설치하지 않는다. 데이터는 항상 서버 `/api/...`로 요청한다.
2. **비밀 키를 화면 코드에 넣지 않는다.** 비밀 키 이름에 `VITE_`를 붙이지 않는다.
3. **서버에서 로그인 사용자는 `get_current_user(request, response)`로 가져온다.** user_id를 요청 값(body, 주소)으로 받지 않는다.
4. **색은 `styles.css` 맨 위 변수만 쓴다:** `var(--main)`(로고 초록), `var(--bg)`(흰색: 카드·메뉴 바), `var(--page)`(회색 바탕), `var(--soft)`(옅은 회색 칸), `var(--text)`, `var(--error)`. `#077139` 같은 색 코드를 직접 쓰지 않는다. 디자인은 "흰 카드 + 회색 점 무늬 바탕, 초록은 버튼·링크에만"이다. 카드는 기존 `.card` class를 쓴다.
   아이콘은 이모지 대신 `components/Icon.tsx`(`<Icon name="mic" />`)를 쓴다.
5. **한 줄에 한 문장.** `if (!x) return;` 처럼 한 줄로 쓰지 않고 중괄호와 줄바꿈으로 쓴다.
6. **모든 API 주소는 `/api`로 시작한다.**
7. **서버 오류 응답에는 DB 오류 원문을 넣지 않고** 한국어 안내 문구만 보낸다 (`HTTPException(400, "…")`).
8. 팀장 파일(`App.tsx`, `auth.py`, `Account.tsx`, `styles.css` 등)을 크게 바꿀 때는 팀장에게 먼저 말한다.
9. 작업은 `feature/작업이름` 브랜치에서 하고 PR로 올린다. `main`에서 직접 작업하지 않는다.

## 자주 쓰는 코드 모양

**서버에 요청하기** (`client/src/api.ts`)
```tsx
import { api, ApiError } from "../api";

// GET: 주소에서 /api는 빼고 쓴다
const data = await api<{ balance: number }>("/points");

// body가 있으면 자동으로 POST
await api("/recycle", { body: { bin_id: 1, item_type: "pet", quantity: 3 } });

// 다른 방식은 method로
await api("/auth/me", { method: "DELETE" });

// 실패하면 ApiError가 던져지고 message에 서버의 한국어 안내 문구가 들어 있다
try {
  await api("/points");
} catch (err) {
  if (err instanceof ApiError) {
    setError(err.message);
  }
}
```

**로그인 상태 가져오기** (`client/src/auth/AuthContext.ts`)
```tsx
import { useAuth } from "../auth/AuthContext";

const { user, logout } = useAuth();   // user: { id, email, name, phone } 또는 null(로그아웃 상태)
```

**새 페이지 연결하기** (`client/src/App.tsx`)
```tsx
import Faq from "./pages/Faq";                 // 위쪽 import 모음에 추가
<Route path="/faq" element={<Faq />} />       // <Routes> 안에 추가
```
페이지 이동은 `react-router-dom`의 `<NavLink to="/faq">` 또는 `const navigate = useNavigate(); navigate("/");`

**서버에 로그인 필요한 API 만들기** (`Server/auth.py` 안)
```python
@router.delete("/me")
def delete_me(request: Request, response: Response):
    user = get_current_user(request, response)   # 로그인 안 했으면 여기서 401
    ...
```
- `router = APIRouter(prefix="/api/auth")` 이므로 `@router.delete("/me")` = `DELETE /api/auth/me`
- 같은 파일의 `change_password` 함수가 참고하기 좋은 예시다.
- 오류 원문은 `log.warning("…실패: %s", e)`로 서버 로그에만 남기고, 응답은 `HTTPException(500, "한국어 문구")`.

## 이미 있는 서버 API

| 방식 | 주소 | 하는 일 |
|---|---|---|
| POST | `/api/auth/register` | 회원가입 `{ email, password, name, phone }` |
| POST | `/api/auth/login` | 로그인 `{ email, password }` |
| POST | `/api/auth/logout` | 로그아웃 |
| GET | `/api/auth/me` | 내 정보 (로그인 안 했으면 401) |
| PATCH | `/api/auth/me` | 이름·전화번호 수정 `{ name, phone }` |
| POST | `/api/auth/password` | 비밀번호 변경 `{ current_password, new_password }` |
| GET | `/api/points` | `{ balance, earned, spent, history[] }` (history `type`: `earn` 적립 / `redeem` 환전 / `photo` 챗봇 사진) |
| GET | `/api/bins/nearby?lat=&lng=&limit=3` | 가까운 자판기 (`distance_km` 포함) |
| GET | `/api/recycle/info` | 인증 화면용 정보 |
| POST | `/api/recycle` | 인증 후 포인트 적립 `{ bin_id, item_type, quantity }` |
| GET | `/api/redemptions/info` | 환전 화면용 `{ balance, min_amount }` (로그인) |
| POST | `/api/redemptions` | 환전 신청 `{ amount }` (1,000 이상, 잔액 이하) |
| POST | `/api/chat` | 챗봇 질문 `{ message, conversation_id?, history?, image?, lat?, lng? }` → `{ reply, conversation, photo, sources }` (비로그인도 가능, 사진은 로그인만. sources = 참고한 지침 항목) |
| GET | `/api/chat/photo-info` | 오늘 사진 질문 현황 (로그인) |
| GET | `/api/chat/conversations` | 내 대화 목록 최대 10개 (로그인) |
| GET · DELETE | `/api/chat/conversations/{id}` | 대화 내용 보기 · 삭제 (로그인) |
| GET | `/api/chat/messages/{id}/image` | 대화에 올렸던 사진 (본인 것만) |
| POST | `/api/chat/stt` | 녹음 파일 → 글자 (form-data `audio`) |
| POST | `/api/chat/tts` | `{ text }` → mp3 |

로그인은 서버가 **HttpOnly 쿠키**로 관리한다. 화면 코드에서 토큰을 직접 다루지 않는다 (`api()`가 쿠키를 자동으로 보냄).

## DB (Supabase)

| 테이블 | 칸 |
|---|---|
| `profiles` | user_id, name, phone |
| `bins` | id, name, lat, lng, fill_level(찬 정도 0~100%) |
| `recycle_logs` | id, user_id, bin_id, item_type(`pet`/`can`), quantity, points, created_at |
| `redemptions` | id, user_id, amount, status, created_at |
| `chat_conversations` | id, user_id, title, created_at, updated_at (챗봇 대화, 사용자당 최대 10개) |
| `chat_messages` | id, conversation_id, role(`user`/`assistant`), content, has_image, image(올린 사진), created_at |
| `photo_uploads` | id, user_id, cost(무료 0 · 추가 20), created_at (챗봇 사진 질문 기록) |

- 보유 포인트는 저장하지 않고 계산한다: 적립 합계 − 환전 합계 − 사진 추가 사용 합계.
- 포인트: 페트병 10, 캔 15 (1개당). 하루 인증 5회. 유리병은 받지 않음(11/26 제외).
- profiles·recycle_logs·redemptions·chat_conversations(+chat_messages)·photo_uploads는 회원을 지우면 **자동으로 같이 지워진다** (on delete cascade). 회원 탈퇴는 `supabase.auth.admin.delete_user(user.id)` 한 번이면 된다.

## 내 작업 메모

**자판기 자료** `data_collection/incheon_bins.json` (수퍼빈 공개 자료를 한 번 수집한 원본, 인천 58곳)
- 팀장이 `Server/load_bins.py`로 DB `bins`에 넣는다(이름·주소·좌표). 화면용 `client/src/data/bins.json`은 11/26에 지웠다.
- 찬 정도는 DB에 없고 서버가 수거 시간 기준으로 계산한다. 수거 시간은 모든 자판기 공통(월·수·금·일 오전 10시, 서버 상수).

**지도** `client/src/pages/MapPage.tsx`
- 네이버 지도 스크립트는 `client/index.html`에서 이미 불러온다(`ncpKeyId` 방식). **스크립트를 다시 넣지 않는다.**
- 코드에서 바로 `new naver.maps.Map(div, {...})`를 쓴다. 타입(`@types/navermaps`) 설치되어 있다.
- `useRef`로 지도 `<div>`를 잡고, `useEffect` 안에서 지도를 만들고, 정리 함수에서 `map.destroy()`.
- 지도 `<div>`에 높이가 없으면 안 보인다 (`styles.css`에 `.map { height: 500px; }`).
- 11/26부터 서버 `GET /api/bins`(DB)에서 받아온다. `/map?bin=번호`로 오면 그 자판기로 이동한다(챗봇 링크). 자판기를 바꾸려면 `data_collection/incheon_bins.json`을 고친 뒤 팀장이 `load_bins.py`를 실행한다.

**햄버거 메뉴** `client/src/App.tsx`의 `<header className="topbar">` 안
- 메뉴 항목: 내 정보 관리(`/account`, 이미 있음), 자주하는 질문(`/faq`), 약관 및 정책(`/terms`), 공지사항(`/notice`, 옵션)
- `<header>`는 11/24에 바뀌었다(흰 바탕, 초록 로고 `logo.png`, 메뉴 굵게, 로그인 이름 크게). ☰ 버튼은 최신 `App.tsx` 위에 추가한다.
- 새 페이지는 `<section>` 안에 `<h1>` 제목 + `.card` 카드를 쓰면 다른 페이지와 같은 모양이 된다 (`pages/Points.tsx` 참고).

**회원 탈퇴** (11/26 팀장이 구현 완료, 내가 할 일 없음)
- 서버: `auth.py`의 `DELETE /api/auth/me` `{ password }` (비밀번호 확인 → `delete_user` → 쿠키 삭제)
- 화면: `Account.tsx`의 `WithdrawForm` (비밀번호 + "확인했어요" 체크 + 확인 창), `useAuth()`의 `deleteAccount()`
