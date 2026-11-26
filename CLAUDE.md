# ReBin (리빈) 프로젝트 안내

재활용 웹사이트. 페트병 자판기 위치·찬 정도를 지도에서 보고, 인증으로 포인트를 쌓고,
분리배출 방법은 챗봇에게 묻는다. 수퍼빈 앱을 벤치마크로 하되 이름·색·문구는 자체 제작.

- 마감: 2026-12-15(화) 제출 (11/24 변경, 원래 12/11). 시연은 로컬(배포 안 함)
- 팀: 2명. 팀장(민식)이 서버와 핵심 기능, 팀원(석민)이 지도·자판기 자료·메뉴 페이지 담당
- 실제 자판기와 연동하지 않음. 찬 정도(fill_level), 인증, 환전은 모두 시뮬레이션

## 기술 스택

| 구분 | 기술 |
|---|---|
| client | React 19, TypeScript, Vite 8, react-router-dom, ESLint |
| Server | Python 3.12, FastAPI, Uvicorn |
| DB·로그인 | Supabase (PostgreSQL, Supabase Auth), supabase-py |
| 챗봇 | OpenAI API (`openai` 패키지). 채팅 `gpt-5.4-mini`(function calling), STT `gpt-4o-mini-transcribe`, TTS `gpt-4o-mini-tts` |
| RAG | LangChain(`langchain-openai`, `langchain-chroma`) + Chroma 로컬 DB(`Server/chroma_DB/`), 임베딩 `text-embedding-3-large` |
| 지도 | 네이버 지도 Web Dynamic Map |

## 폴더 구조

```
Generative_AI_Project/
├── .env                  server + client 공용 환경변수 (커밋 금지)
├── .gitignore
├── package.json          실행 명령 통합 (concurrently)
├── scripts/stop-server.ps1
├── Server/               main.py, db.py, auth.py, points.py, bins.py, recycle.py,
│                         redeem.py, ai.py, chat.py, voice.py, guest_limit.py, rag.py, build_rag_db.py,
│                         load_bins.py(인천 자판기 DB 넣기), seed_dev.py(테스트 회원), kst.py(한국 시간·오늘 0시 공용),
│                         rag_data/<지역>/*.txt (RAG 자료), chroma_DB/ (생성물, gitignore), venv/
├── data_collection/      팀원이 수집한 자판기 자료 (incheon_bins.json = DB에 넣은 원본 58곳)
└── client/               src/ (App.tsx, main.tsx, styles.css, pages/)
```

## 실행

- `npm run dev`: 남은 서버 프로세스 정리 후 server + client 동시 실행
- `npm run dev:server`: `cd Server && venv\Scripts\python -m uvicorn main:app --reload` (8000 포트)
- `npm run dev:client`: client 실행 (5173 포트, `/api`는 8000으로 프록시)
- `npm run stop`: 8000 포트를 점유한 프로세스 종료
- Python 패키지 설치는 반드시 `Server\venv\Scripts\python -m pip install ...` (전역 설치 금지)
- `.env` 수정 후에는 server와 client 모두 재시작

## 반드시 지킬 규칙

1. **Supabase는 서버에서만 사용한다.** client는 `/api/...`로만 요청하고 supabase-js를 쓰지 않는다.
2. **비밀 키는 서버 전용.** `SUPABASE_KEY`(sb_secret), `OPENAI_API_KEY`는 client 코드에 절대 넣지 않는다.
   `VITE_`로 시작하는 변수만 브라우저에 노출되므로 비밀 키 이름에 `VITE_`를 붙이지 않는다.
   (네이버 지도 Client ID는 브라우저용 키라 `VITE_NAVER_MAP_CLIENT_ID`로 둬도 된다.)
3. **user_id는 요청 값이 아니라 로그인 세션에서 가져온다.** 포인트 계산, 일일 제한, 잔액 확인은 모두 서버에서 한다.
4. **입력값 검증**: 개수·금액은 양의 정수, 문자열 길이 제한, 전화번호는 `010` + 숫자 8자리.
5. **오류 응답에 stack, SQL, DB 오류 내용을 노출하지 않는다.**
6. **모든 API 주소는 `/api`로 시작한다.**
7. **색은 `client/src/styles.css` 맨 위 CSS 변수로만 쓴다.** (`--main` 로고 초록 #077139, `--bg` 흰색(카드·메뉴 바·초록 위 글자), `--page` 옅은 회색 단색 바탕(#f8fafc), `--dot` 옅은 회색 선, `--soft` 봇 말풍선, `--text`, `--shadow`, `--error`)
   11/24 디자인 방향: 흰 카드 + 옅은 회색 바탕 + 초록은 버튼·링크·내 말풍선·선택된 메뉴에만 (눈 피로 줄이기). 11/26 점 무늬 없애고 단색 바탕
   **나이트 모드(11/26)**: `:root[data-theme="dark"]`에 같은 변수의 어두운 값(+ `--footer-bg`·`--footer-text`). **색 변수를 추가하면 나이트 모드 값도 같이 적을 것.**
   푸터(GitHub 아이콘 옆, 비로그인도 사용) `components/ThemeToggle.tsx` [데이 | 나이트] → `src/theme.ts`(localStorage `rebin-theme`) → `<html data-theme>`. 깜빡임 방지로 `index.html` 스크립트가 먼저 적용. 상단 로고는 나이트에서 filter로 흰색
8. **코드 스타일**: 한 줄에 한 문장. 짧아도 세미콜론으로 이어 쓰지 않고 줄을 나눈다.

## 로그인 방식 (구현 완료, `Server/auth.py`)

- 서버가 Supabase Auth로 가입·로그인을 처리하고, access token·refresh token을 **HttpOnly 쿠키**(SameSite=Lax)에 저장한다.
- 세션 유지 시간(11/26): **마지막 요청 후 1시간**(`auth.py`의 `SESSION_MAX_AGE`). 로그인 상태로 요청할 때마다 refresh 쿠키를 1시간으로 다시 채움 → 쓰는 동안은 안 끊기고, 1시간 쉬면 로그아웃
- client는 토큰을 직접 다루지 않고, `GET /api/auth/me`로 로그인 상태를 확인한다. (`client/src/auth/`의 `useAuth()`)
- 가입 시 Auth 계정 생성 후 `profiles`에 이름·전화번호를 저장한다. 저장 실패 시 Auth 계정을 삭제(롤백)한다.
- 이메일·전화번호 중복이면 400. 전화번호는 하이픈을 제거해 `01012345678` 형태로 저장한다.
- 이메일 인증 없음(`email_confirm: True`). 이름 1~20자, 비밀번호 6~30자(11/26 변경. 화면은 "6자 이상"만 표시하고 입력칸 maxLength로 30자 넘게 안 쳐짐, 상수는 `auth/AuthContext.ts`).
- 로그인이 필요한 API는 `get_current_user(request, response)`로 사용자를 얻는다. (만료 시 refresh 토큰으로 자동 갱신, 미로그인 401)
- 비로그인도 쓸 수 있는 API(챗봇·음성)는 `get_optional_user(request, response)` (미로그인이면 None)
- 오류 원문은 서버 로그(`uvicorn.error`)에만 남기고, 응답에는 정해 둔 한국어 문구만 보낸다.
- client 요청은 `api.ts`: `api()`(JSON), `apiFetch()`(파일 요청 기본, chatApi.ts가 사용), `errorMessage(err, 기본 문구)`(catch에서 화면 문구). 11/26 정리 때 중복 제거

## DB (Supabase, 모든 테이블 RLS 활성화 · 서버는 secret 키로 접근)

| 테이블 | 칸 | 비고 |
|---|---|---|
| (Supabase Auth) | id(uuid), email, password | 이메일·비밀번호는 Auth가 관리 |
| `profiles` | user_id(uuid, PK, auth.users 참조, cascade), name, phone(unique, `^010[0-9]{8}$`) | |
| `bins` | id(GENERATED ALWAYS → upsert 불가), name, lat, lng, address(text, 11/26 추가·58곳 채움), fill_level(**안 씀**, 찬 정도는 bins.py가 계산), accepts(text[], 받는 품목 pet/can), open_days(`weekdays`/`everyday`), open_hour·close_hour(int), daily_limit(int, 1인당 하루 개수) (운영 정보 5칸 11/26 추가) | 수거 시간은 칸 없이 모든 자판기 공통 상수(`bins.py`의 `COLLECT_TIME` = "월·수·금·일 오전 10시", 11/26 결정) |
| `recycle_logs` | id, user_id, bin_id, item_type, quantity(>0), points, created_at | 적립 기록 |
| `redemptions` | id, user_id, amount(>0), status(기본 '신청됨'), created_at | 환전 신청 (`Server/redeem.py`, 11/24 구현) |
| `chat_conversations` | id, user_id(cascade), title(첫 질문 앞 30자), created_at, updated_at | 로그인 사용자 대화. 사용자당 최대 10개, 넘으면 updated_at 오래된 것부터 서버가 삭제 |
| `chat_messages` | id, conversation_id(chat_conversations 참조, cascade), role(`user`/`assistant`), content, has_image(기본 false), image(text, 사진 data URL, 11/20 추가), created_at | 사진은 대화를 다시 열 때 보여주기용. 목록 API에서는 image 칸을 빼고 조회 |
| `photo_uploads` | id, user_id(cascade), cost(>=0, 무료 0 · 추가 20), created_at | 챗봇 사진 질문 기록 (하루 개수 세기 + 포인트 차감) |

- 보유 포인트는 저장하지 않고 계산: `recycle_logs.points 합계 - redemptions.amount 합계 - photo_uploads.cost 합계`
- 여러 행을 한 번에 insert할 때 빠진 칸은 기본값이 아니라 null이 된다 (chat_messages.has_image는 꼭 적기)

## 서버 주소 초안

| 방식 | 주소 | 하는 일 |
|---|---|---|
| POST | `/api/auth/register` | 회원가입 `{ email, password, name, phone }` |
| POST | `/api/auth/login` | 로그인 `{ email, password }` |
| POST | `/api/auth/logout` | 로그아웃 |
| GET | `/api/auth/me` | 내 정보 (미로그인 401) |
| PATCH | `/api/auth/me` | ✅ 내 정보 수정 `{ name, phone }` (이메일은 변경 불가, 남의 전화번호면 400) |
| POST | `/api/auth/password` | ✅ 비밀번호 변경 `{ current_password, new_password }` (현재 비밀번호 확인 후 변경, 쿠키 재발급) |
| DELETE | `/api/auth/me` | ✅ 회원 탈퇴 `{ password }` (11/26, 비밀번호 확인 → `delete_user` → cascade로 포인트·기록·대화 삭제 → 쿠키 삭제) |
| GET | `/api/bins` | ✅ 지도용 자판기 전체 `{ bins[] }` (찬 정도는 수거 시간 기준 계산, 아래 기능 규칙) |
| GET | `/api/bins/nearby?lat=&lng=&limit=3` | ✅ 가까운 자판기 (`distance_km` 포함, 위치 없으면 거리 null). `bins.py`의 `find_nearby_bins()`는 챗봇에서도 재사용 |
| GET | `/api/recycle/info` | ✅ 인증 화면용 정보 `{ points(품목별), max_quantity, daily_limit, today_count }` |
| POST | `/api/recycle` | ✅ 인증 후 포인트 적립 `{ bin_id, item_type, quantity }` (quantity 1~100 정수, 하루 5회, 가득 찬 자판기 거부, 넣은 개수만큼 fill_level +1%) |
| GET | `/api/points` | ✅ 보유 포인트와 내역 `{ balance, earned, spent, history[] }` (history: `type`이 `earn`/`redeem`/`photo`, 최신순). `points.py`의 `get_balance()`는 환전·인증·사진에서 재사용 |
| POST | `/api/chat` | ✅ 챗봇 `{ message, conversation_id?, history?, image?, lat?, lng? }` → `{ reply, conversation, photo, sources, bins, links }` (sources = RAG 참고 자료 `[{source, page, item, detail}]`, bins = 자판기 함수로 찾은 자판기 `[{id, name, address, fill_level, distance_km}]` → 말풍선 아래 카드, 누르면 `/map?bin=id`, links = 서버가 정한 이동 버튼 `[{label, to}]`. 셋 다 저장 안 함). 로그인: conversation_id로 DB 대화 이어가기. 비로그인: history(최근 10개)로 문맥 전달, 사진 401 |
| GET | `/api/chat/photo-info` | ✅ 사진 현황 `{ free_per_day, cost, daily_max, today_count, free_left, next_cost }` (로그인) |
| GET | `/api/chat/conversations` | ✅ 대화 목록 (최근 사용순, 최대 10개, 로그인) |
| GET | `/api/chat/conversations/{id}` | ✅ 대화 내용 `{ id, title, messages[] }` (본인 것만, 아니면 404) |
| DELETE | `/api/chat/conversations/{id}` | ✅ 대화 삭제 |
| GET | `/api/chat/messages/{id}/image` | ✅ 올렸던 사진 이미지 (본인 대화만, 아니면 404. 화면 `<img src>`용) |
| POST | `/api/chat/stt` | ✅ 녹음 → 글자. form-data `audio` (webm/mp4/mp3/ogg/wav, 3MB) → `{ text }` |
| POST | `/api/chat/tts` | ✅ 글자 → mp3. `{ text }` (1,000자) |
| GET | `/api/redemptions/info` | ✅ 환전 화면용 `{ balance, min_amount }` |
| POST | `/api/redemptions` | ✅ 환전 신청 `{ amount }` (정수 1,000~1,000,000, 잔액 이하) → `{ redemption, balance }` |

- `/api/health`, `/api/db-check`는 현재 `main.py`에 없음 (11/20 확인)

## 기능 규칙

- **인증 = 넣기 전에 본인 확인**: 자판기 앞에서 먼저 "누구인지" 인증하고(로그인 세션으로 확인), 그다음 병·캔을 넣는다.
  흐름: 인증 버튼 → 자판기 선택 → (본인 확인) → 품목·개수 입력(투입 시뮬레이션) → 서버가 포인트 계산 후 `recycle_logs` 저장.
  일일 인증 횟수 제한(예: 5회)은 서버에서 검사.
- **자판기 운영 정보(11/26)**: 받는 품목은 수퍼빈 실제 자료(54곳 페트병만, 4곳 페트병·캔), 운영 시간(평일/매일/24시간 5종)·1인당 하루 개수(50/100/200)는 `load_bins.py`가 이름 씨앗 무작위로 채움.
  `bins.py`의 `add_status()`가 `hours`(문구)·`open_now`를 붙임. 인증(`recycle.py`)은 운영 시간·받는 품목·그 자판기 1인당 하루 한도를 서버에서 검사. 지도 정보창·인증 목록·챗봇 카드에 표시
- **찬 정도 시뮬레이션(11/26)**: DB에 저장하지 않고 `bins.py`의 `add_fill_levels()`가 볼 때마다 계산.
  `자판기별 속도(시간당 0.8~2%, id 씨앗 난수) × 지난 수거(월·수·금·일 10시) 후 시간 + 그 뒤 recycle_logs 넣은 개수 × 1%`, 최대 100.
  지도·홈·챗봇·인증(가득 참 검사)이 모두 이 함수 사용. 수거 요일·시각은 `COLLECT_WEEKDAYS`·`COLLECT_HOUR` (글자 `COLLECT_TIME`과 같이 고칠 것)
- **item_type 값**: `pet`(페트병), `can`(캔). 화면 표시 이름은 client에서 변환.
  11/26: 유리병(`glass`)은 실제 자판기에 넣기 어려워 **전부 제외**(서버 POINTS·화면·챗봇 안내·테스트 데이터). 챗봇은 유리병 분리배출 방법만 안내
- **포인트 규칙**: 페트병 10, 캔 15 (서버 상수 `recycle.py`의 `POINTS`, 홈 `ITEM_POINTS`도 같게)
- **환전(옵션)**: 최소 1,000포인트, 신청 즉시 차감, 계좌번호는 받지 않음.
- **챗봇**:
  - 분리배출 안내(재활용품, 음식물 쓰레기, 위험 물품)
  - 현재 위치 기준 가장 가까운 자판기 3곳의 찬 정도·수거 시간 안내 (거리 계산은 서버)
  - 재활용과 관계없는 질문(날씨, 수학 등)은 답하지 않고 안내 문구로 응답 (시스템 프롬프트로 제한)
  - 자판기 정보는 function calling(`get_nearby_bins`)으로 필요할 때만 조회. 위치는 모델이 아니라 요청의 lat/lng를 쓴다. 다음 수거일은 서버가 계산한 `next_collect`("내일(금요일) 오전 10시")를 그대로 말하게 함(11/26, 모델이 요일 계산을 틀림)
  - 내 포인트(11/26): function calling `get_my_points` (인자 없음, user_id는 로그인 세션 → `run_tool(name, body, user_id)`). 보유·적립·사용, 최근 적립 3건, 오늘 인증 횟수, 환전 가능. 비로그인은 logged_in false
  - 이동 버튼(11/26): `make_links()`가 쓴 함수로 결정. 자판기 → [인증하러 가기](비로그인 [로그인하기]), 포인트 → [포인트 내역 보기](+1,000P 이상 [환전하기], 비로그인 [로그인하기]). 모델은 답에 링크를 쓰지 않음
  - **로그인**: 대화 DB 저장(최대 10개, 왼쪽 목록), 사진 가능. **비로그인**: 대화 하나(저장 안 함, 화면이 history 전송), 사진 불가,
    질문·STT·TTS 각각 IP당 하루 20번(`guest_limit.py`, 서버 메모리라 재시작 시 초기화)
  - 사진 질문: **하루 3장 무료, 이후 1장 20P, 하루 최대 10장** (`chat.py` 상수. 11/20 변경: 사진 1장 비용 약 4~5원, 1P≈1원 기준).
    화면에서 1024px jpg로 줄여 보내고, 서버가 형식·2MB·개수·잔액 검사. **답변 성공 후에만** `photo_uploads` 기록(=차감).
    사진은 `chat_messages.image`에 저장(대화·회원 삭제 시 cascade). 지난 사진은 OpenAI에 다시 보내지 않음(비용)
  - 음성(11/20 결정, 하기로 변경): 마이크 녹음(최대 30초) → `/api/chat/stt` → 입력창에 글자 / 봇 말풍선 듣기 → `/api/chat/tts` → mp3 재생
    11/24: 이모지 대신 선 아이콘(`components/Icon.tsx`: mic·stop·camera·speaker, currentColor). 녹음 중에는 입력창 자리에 소리 막대 + 시간(`components/VoiceMeter.tsx`, Web Audio AnalyserNode)
    11/26: TTS는 괄호 안 보충 설명을 빼고 읽음(`voice.py`의 `speakable()`, "ReBin(리빈)" → "ReBin"), 숫자 뒤 P는 "포인트"로 읽음("480P" → "480포인트", PET 같은 단어는 그대로)
  - 포인트 제도 질문(11/26): "1포인트는 얼마야?", "어디에 써?"에 답함. `chat.py`의 [포인트 제도] 프롬프트(1P = 1원, 적립 기준, 환전 1,000P↑, 사진 질문 비용, 시연용이라 실제 입금 없음은 물을 때만). 숫자는 코드 상수로 채움
    + 한도(보유 한도 없음, 하루 인증 5회·1회 100개·자판기별 1인당 하루 개수, 환전 1회 최대 1,000,000P). ReBin 서비스 질문은 거절하지 않고, 정해지지 않은 건 "아직 정해진 기준이 없어요"
  - `OPENAI_API_KEY`가 없어도 서버는 켜지고 챗봇·음성만 503 (팀원은 키를 비워 둠)
  - RAG(11/24 완료): 질문마다 `rag.search()`로 환경부 지침에서 유사도 0.1 이상 최대 3개를 찾아 `build_messages()`가 [참고 자료] 시스템 메시지로 붙임.
    이전 대화가 있으면 질문 다듬기(교안 query augmentation) 후 "원래 질문 + 다듬은 질문"으로 검색. 사진 질문은 검색 안 함, 자판기 함수를 쓴 답은 sources 비움.
    구청 안내 문구는 자료에 없고 지역마다 다른 항목일 때만. 자료 수정 시 `Server\venv\Scripts\python Server\build_rag_db.py` 다시 실행 + 서버 재시작
  - 수익 모델(발표용): 지금은 포인트로 사진 추가, 확장으로 유료 회원·지자체/운영사 제휴 (README "수익 모델" 참고)

## 화면

- 메뉴(11/26 정리, `App.tsx`): 홈, 챗봇, 지도, (로그인 시) 마이페이지, **기타 ▾**(자주 묻는 질문·공지사항·이용약관 펼침, `MORE_LINKS`), 로그인 시 이름·로그아웃 / 비로그인 시 **[로그인 / 회원가입]** 테두리 버튼 하나.
  로그인·회원가입 화면 맨 위에 탭 `components/AuthTabs.tsx`로 서로 오감. 700px 이하는 햄버거 메뉴
- 화면 모드(11/26): 처음엔 마이페이지에 뒀다가 푸터로 옮김 (`Footer.tsx`의 `.footer-tools`: GitHub 아이콘 + [데이 | 나이트])
- 접속 팝업(11/26, `components/OpenPopup.tsx`, App.tsx 맨 아래): "리빈 v1 오픈" [일주일 동안 안 보기](localStorage `rebin-popup-hide-until`) [닫기], 바깥·Esc로도 닫힘
- 푸터 GitHub 아이콘(11/26): `Footer.tsx`의 `GITHUB_URL` = 팀장 프로필(저장소가 Private라 프로필로 연결)
- 홈 소개 버튼은 아래 포인트 줄 버튼과 세로 정렬(`.home-hero-actions` margin-right 25px = `.home-bar` 좌우 여백 24px + 테두리 1px)
- 푸터(11/20, `components/Footer.tsx`, App.tsx의 `<main>` 다음): 소개 + 서비스·내 계정·도움말 링크, 아래줄 개인정보 처리방침(`/terms#privacy`)·이용약관(`/terms`)·저작권.
  배경 `var(--text)`, 글자 `var(--bg)`. `#root`를 세로 flex로 해서 짧은 페이지에서도 맨 아래에 붙음
- 로고(11/20): `client/src/assets/logo-original.png`(Nano Banana 생성, 흰 배경 원본)에서 흰 배경을 지워 만든 투명 PNG 2개.
  `logo.png`(초록, 상단 메뉴 40px. 11/26부터 홈 본문에는 로고 없음) · `logo-white.png`(흰색, 푸터 52px). 상단 메뉴는 11/24부터 흰 바탕 + 메뉴 글자 굵게 + 로그인 이름 크게(초록). 이미지 색은 CSS 변수로 안 바뀌므로 사이트 색을 바꾸면 로고도 다시 만들 것.
  탭 아이콘(11/26 수정): `client/public/favicon.svg` 초록(#077139) 둥근 정사각형 + 흰 순환 화살표 두 개가 R을 감싼 모양 (로고가 가로로 길어 따로 만듦. 색 변수 적용 안 됨. **SVG 주석 안에 `--` 금지**(파일이 깨져 기본 아이콘이 보임). 바꾸면 `index.html`의 `?v=` 숫자를 올려 브라우저 캐시 무효화)
- 폰트(11/20): 본문·사이트 전체 = **엘리스 디지털배움체**(`--font`, `styles.css`의 `@font-face` 400·700, jsdelivr noonnu woff),
  제목 h1·h2 = **주아 Jua**(`--font-title`, `client/index.html`에서 구글 폰트 link, 굵기 하나라 font-weight 400).
  못 받으면 맑은 고딕. 폰트를 바꿀 때는 변수와 `@font-face`/link만 고치면 됨
- Windows에서 Vite가 같은 파일의 연속 수정 중 마지막을 놓쳐 옛 코드를 내보내는 일이 있음 → 쓰기 전에 정의 먼저, 이상하면 `touch 파일` 또는 client 재시작
- 홈(11/26 개편, 팀장이 받아 온 시안 참고): 소개(제목 "헷갈리면 묻고, 넣으면 쌓이고" + 오른쪽에 [리빈봇에게 묻기] 채움·[자판기 찾기] 테두리)
  → 한 줄 막대(로그인: 보유 포인트·환전하기 링크·자판기 인증하기·포인트 내역 / 비로그인: 로그인 안내) → 2단 카드 7:5(왼쪽 가까운 자판기 3곳, 오른쪽 이용 방법 3단계 + 품목별 적립 기준). 800px 이하는 1단
- 팀원 담당 파일: `pages/MapPage.tsx`, 메뉴·자주하는 질문·약관 페이지. 이 파일들은 팀원과 상의 없이 크게 바꾸지 않는다.
- 지도(11/26 연결 완료): `MapPage.tsx`가 `GET /api/bins`로 DB 자판기를 받아 마커를 그림. `/map?bin=번호`면 그 자판기로 이동·정보창(챗봇 링크용). (화면용 `client/src/data/bins.json`·`make_bins.py`는 11/26 정리 때 삭제, 원본은 `data_collection/`)
- 팀원 새 페이지 주소: 자주하는 질문 `/faq`(`pages/Faq.tsx`), 약관 `/terms`(`pages/Terms.tsx`), 공지사항(옵션) `/notice`(`pages/Notice.tsx`)
- 문서 역할: `README.md` = 프로젝트 개요(동기·요구사항·진행 상황·일정), `docs/팀원-가이드.md` = 팀원 할 일·규칙·Claude 무료 버전용 프롬프트,
  `docs/환경-구축-가이드.md` = 프로그램 설치·clone·패키지·.env·실행, Windows 전용 (설치·실행 명령이 바뀌면 이 파일을 고칠 것),
  `docs/git-가이드.md` = 브랜치·커밋·PR 매일 작업 순서,
  `docs/claude-프로젝트-소개.md` = 팀원이 무료 Claude 대화에 첨부하는 자료(진행 상황·파일 구조·규칙·코드 모양·API).
  `docs/코드-읽기-가이드.md` = 팀장 공부용. 프로젝트 전체 기능(뼈대·로그인·내 정보·홈·인증·포인트·챗봇 9단계·지도·디자인·도구·미구현)별로
  흐름 그림 + 표 하나(순서·파일·부분·줄 링크·하는 일, 흐름 순서대로) + 설명·주석 진행 상황(11/24: 챗봇 1·2·4·6·7·9(RAG)단계만 설명·주석 완료, 나머지 ⬜).
  기능 추가나 큰 수정으로 줄이 바뀌면 이 문서의 줄 번호와 진행 상황 표도 갱신할 것
  **기능 완료·API 추가·파일 추가 시 이 파일의 진행 상황 표와 API 표도 같이 갱신할 것.**
  기능이 완료되면 README의 "요구사항과 진행 상황" 표 상태도 같이 갱신할 것
- **네이버 지도 스크립트는 `client/index.html`에서 이미 불러온다** (`?ncpKeyId=%VITE_NAVER_MAP_CLIENT_ID%`, Vite가 키 값을 채움).
  파라미터 이름은 반드시 `ncpKeyId` (11/17 확인. 옛 이름 `ncpClientId`는 인증 실패).
  지도 페이지에서는 스크립트를 또 넣지 말고 바로 `new naver.maps.Map(div, {...})`를 쓰면 된다. 타입은 `@types/navermaps` 설치·등록됨
  NCP 콘솔 Web 서비스 URL에는 `http://localhost` 등록됨(포트 없이). 배포 시 배포 주소 추가

## 일정

| 주차 | 팀원 | 팀장 |
|---|---|---|
| 1주 (~11/22) | 자판기 자료 조사, 메뉴·자주하는 질문·약관 페이지 | 환경 구축(완료), 회원가입·로그인, 홈 화면 |
| 2주 (~11/26) | 지도 (11/24 중간 점검) | 인증·포인트, 포인트 내역, 내 정보 관리, 챗봇 |
| 2주 (11/27~29) | 기능 테스트 | 지도 `/api/bins` 연결, 통합 |
| 3주 (11/30~12/11) | 시험 준비 | 옵션 기능, 디자인 정리, 발표 자료 |

## 현재 상태와 다음 작업

- 완료: 환경 구축, client↔Server 프록시 연결, Supabase 연결(`/api/db-check` 정상), 테이블 생성(profiles, bins, recycle_logs), 화면 틀(메뉴·페이지 전환), `Server/requirements.txt`, `.env`의 `VITE_SUPABASE_*` 삭제, README.md(팀원용 환경 구축 안내)
- 완료: 회원가입·로그인 (`/api/auth/*`, 가입·로그인 폼, 로그인 상태에 따른 메뉴, 마이페이지 내 정보) — profiles 저장 방식으로 확정
- DB 확인(11/17): profiles(FK·cascade·phone check·unique), recycle_logs(quantity>0, FK) 제약 정상. `redemptions` 생성 완료. `bins`는 임시 데이터만 있음, `collect_time` 칸 없음
- 완료(11/17): 홈 화면 (ReBin 로고·인증 버튼, 포인트 카드, 가까운 자판기 3곳 + 찬 정도 막대), `GET /api/points`, `GET /api/bins/nearby`.
- 완료(11/17): 인증 `/recycle` (자판기 선택 → 본인 확인 → 품목·개수 투입 → 적립 완료, `Server/recycle.py`), 포인트 내역 `/points`.
  공용: `client/src/bins.ts`(위치 + 가까운 자판기), `components/FillBar.tsx`(찬 정도 막대), `format.ts`. 환전(`/redeem`)은 11/24 구현(`pages/Redeem.tsx`)
- 자판기 데이터(11/26): 인천 58곳만 사용(서울 자료는 안 씀). `Server\venv\Scripts\python Server\load_bins.py`가 `data_collection/incheon_bins.json`을 DB `bins`에 넣음
  ("[테스트]" 자판기·그 적립 기록 삭제, 같은 이름은 주소만 채움). **address 칸은 Supabase SQL `alter table bins add column address text;` 실행 후** load_bins.py 다시 실행.
  칸이 없어도 서버·화면은 동작(select("*")라 address가 없으면 주소만 안 보임)
- 11/26 회원 전체 삭제(사용자 요청, 관련 기록도 cascade로 0건). 새 테스트 계정은 사용자가 직접 만들 예정
- 개발용 테스트 회원: `Server\venv\Scripts\python Server\seed_dev.py` (다시 만들기) / `--clean` (지우기). `test@rebin.dev` / `test1234` (보유 480P), 적립 기록은 실제 자판기 앞 4곳(id 순)
- 완료(11/18): GitHub 저장소 `kimminsik03/Generative_AI_Project` (Private, `main`). `.env`·`venv`·`node_modules` 제외 확인. 팀원 초대·clone 완료.
  **git 규칙:** 팀장은 브랜치 없이 `main`에 직접 커밋(push 전 `npm run dev`로 동작 확인 + `git pull` 먼저), 팀원은 `feature/작업이름` 브랜치 → PR → 팀장이 Merge.
- 완료(11/17): 내 정보 관리 `/account` (이름·전화번호 수정, 비밀번호 변경). 마이페이지에서 링크. 회원 탈퇴는 원래 팀원 담당이었으나 11/26 팀장이 구현(내 정보 관리 맨 아래 카드: 비밀번호 + 확인 체크 + 확인 창)
  (서버에 `DELETE /api/auth/me` 추가 → `get_current_user`로 본인 확인 후 `supabase.auth.admin.delete_user`. 11/18: profiles·recycle_logs·redemptions의 user_id FK를 모두 `on delete cascade`로 변경·확인 완료 → `delete_user` 한 번이면 기록까지 같이 삭제됨.
  새 테이블에 user_id를 둘 때도 `references auth.users(id) on delete cascade`로 만들 것)
  햄버거 메뉴(팀원 담당)에서 "내 정보 관리"는 `/account`로 연결하면 됨
- `.env`에 `OPENAI_API_KEY`(서버), `VITE_NAVER_MAP_CLIENT_ID`(client, 타입은 `client/src/env.d.ts`) 값 입력 완료, 둘 다 동작 확인(11/17)
- 완료(11/20): 챗봇 `/chat` (`ai.py`, `chat.py`, `voice.py`, `guest_limit.py`, `client/src/chatApi.ts`, `pages/Chat.tsx`). DB에 chat_conversations·chat_messages·photo_uploads 생성.
  패키지 `openai`, `python-multipart` 추가 → 팀원은 pull 후 `Server\venv\Scripts\python -m pip install -r Server\requirements.txt` 다시 실행
- 완료(11/24): 챗봇 RAG (수업 12주차 교안 Practice I~V 순서, LangChain + Chroma 로컬).
  자료 `Server/rag_data/<지역>/*.txt` (세부품목 하나 = chunk 하나, `=====`로 구분, 폴더 이름 = region 꼬리표. 지금은 `national/moe_separation_guide.txt` 환경부 별표1 28개, 통합배출 표는 제외).
  `Server/build_rag_db.py`로 `Server/chroma_DB/`(gitignore) 생성·검색 테스트(`--test`) 완료. 임베딩 `text-embedding-3-large`, k=3.
  완료: `Server/rag.py` (서버 시작 시 DB 불러오기 + retriever + 질문 다듬기 체인. `search(history, message)` → Document 목록, `format_context()`. 키·DB 없으면 빈 목록으로 RAG 없이 동작. 이전 대화 없으면 다듬기 생략).
  완료: `chat.py`의 `answer()`(검색 → `build_messages()`에 참고 자료 → 기존 OpenAI 호출 유지) → 응답 `sources` + `Chat.tsx` 말풍선 아래 `<details>` "참고 자료 N개"(방금 받은 답에만, DB 저장 안 함).
  `docs/코드-읽기-가이드.md`에 챗봇 9단계(RAG) 추가, 줄 번호는 11/26 정리 때 전체 갱신.
  범위: 환경부 지침(전국 공통)만. 지역 자료(인천 등)는 넣지 않기로 결정(11/24, 재활용품 배출 방법은 지역 차이가 거의 없음).
  지역마다 다른 항목(음식물·대형폐기물·종량제)과 폐의약품은 RAG 없이 모델 지식 + 구청 안내. 폴더별 region 꼬리표 구조는 확장용으로 유지
- 확인(11/24): 마이크(STT)·사진 질문 실제 화면 테스트 정상
- 완료(11/24): 탭 아이콘, 환전 `/redeem` (`Server/redeem.py` + `pages/Redeem.tsx`, 금액 입력 → 확인 창 → 신청 완료 화면. `ComingSoon`은 11/26 삭제)
- 11/24: 팀원 가이드를 "이어서 시작하기 (11/24)"로 갱신·push. 석민 순서: 메뉴·FAQ·약관 → bins.json → 지도 → 회원 탈퇴 → 테스트 (작업 중엔 main → 내 브랜치 merge, 완성되면 PR)
- **11/27(금) 석민과 만남** (날짜 정하기, 지도·자료 진행 확인)
- 완료(11/26): 테스트 자판기 삭제 → 인천 실제 자판기 58곳 DB 연결, `GET /api/bins`, 지도가 서버에서 받아오게 변경 (`load_bins.py`, `seed_dev.py` 수정)
- **다음 작업:** 디자인 정리, 발표 자료
