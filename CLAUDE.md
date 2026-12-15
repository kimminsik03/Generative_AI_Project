# ReBin (리빈) 프로젝트 안내
 
재활용 웹사이트. 페트병 자판기 위치·찬 정도를 지도에서 보고, 인증으로 포인트를 쌓고,
분리배출 방법은 챗봇에게 묻는다. 수퍼빈 앱을 벤치마크로 하되 이름·색·문구는 자체 제작.
 
- 마감: 2026-12-15(화) 제출 (11/24 변경, 원래 12/11). 시연은 로컬(배포 안 함)
- 팀: 2명. 팀장(민식)이 서버와 핵심 기능, 팀원(석민)이 지도·자판기 자료·메뉴 페이지 담당
- 실제 자판기와 연동하지 않음. 자판기 위치·받는 품목은 수퍼빈 공개 자료(1회 수집), 찬 정도·운영 시간·인증·환전은 시뮬레이션
- **11/26 기능 개발 완료.** 남은 일: 기능 테스트(석민), 기능·코드 이해, 발표 자료
 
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
├── data_collection/      팀원이 수집한 수퍼빈 자료 (incheon_bins.json = DB에 넣은 원본 58곳, incheon_pet_locations.json = 받는 품목)
├── docs/                 팀원 가이드, 환경 구축, git, claude 프로젝트 소개, 코드 읽기 가이드
└── client/               index.html, public/favicon.svg,
                          src/ (App.tsx, main.tsx, api.ts, bins.ts, chatApi.ts, format.ts, theme.ts, styles.css,
                                auth/, components/, pages/, assets/)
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
4. **입력값 검증**: 개수·금액은 양의 정수, 문자열 길이 제한, 전화번호는 `010` + 숫자 8자리. 화면에서 막아도 서버에서 다시 검사한다.
5. **오류 응답에 stack, SQL, DB 오류 내용을 노출하지 않는다.**
6. **모든 API 주소는 `/api`로 시작한다.**
7. **색은 `client/src/styles.css` 맨 위 CSS 변수로만 쓴다.** (`--main` 로고 초록 #077139, `--bg` 흰색(카드·메뉴 바·초록 위 글자), `--page` 옅은 회색 단색 바탕(#f8fafc), `--dot` 옅은 회색 선, `--soft` 봇 말풍선, `--text`, `--shadow`, `--error`, `--footer-bg`·`--footer-text` 푸터, `--overlay` 팝업 뒤 막)
   디자인 방향(11/24·11/26): 흰 카드 + 옅은 회색 단색 바탕 + 초록은 버튼·링크·내 말풍선·선택된 메뉴에만 (눈 피로 줄이기)
   **나이트 모드(11/26)**: `:root[data-theme="dark"]`에 같은 변수의 어두운 값. **색 변수를 추가하면 나이트 모드 값도 같이 적을 것.**
   푸터의 `components/ThemeToggle.tsx` [데이 | 나이트] → `src/theme.ts`(localStorage `rebin-theme`) → `<html data-theme>`. 깜빡임 방지로 `index.html` 스크립트가 먼저 적용. 상단 로고는 나이트에서 filter로 흰색
8. **코드 스타일**: 한 줄에 한 문장. 짧아도 세미콜론으로 이어 쓰지 않고 줄을 나눈다.
 
## 로그인 방식 (`Server/auth.py`)
 
- 서버가 Supabase Auth로 가입·로그인을 처리하고, access token·refresh token을 **HttpOnly 쿠키**(SameSite=Lax)에 저장한다.
- 세션 유지 시간: **마지막 요청 후 1시간**(`SESSION_MAX_AGE`). 로그인 상태로 요청할 때마다 refresh 쿠키를 1시간으로 다시 채움 → 쓰는 동안은 안 끊기고, 1시간 쉬면 로그아웃 (11/26, 원래 30일)
- client는 토큰을 직접 다루지 않고, `GET /api/auth/me`로 로그인 상태를 확인한다. (`client/src/auth/`의 `useAuth()`)
- 가입 시 Auth 계정 생성 후 `profiles`에 이름·전화번호를 저장한다. 저장 실패 시 Auth 계정을 삭제(롤백)한다.
- 이메일·전화번호 중복이면 400. 전화번호는 하이픈을 제거해 `01012345678` 형태로 저장한다.
- 이메일 인증 없음(`email_confirm: True`). 이름 1~20자, 비밀번호 **6~30자**(11/26 변경. 화면은 "6자 이상"만 표시하고 입력칸 maxLength로 30자 넘게 안 쳐짐, client 상수는 `auth/AuthContext.ts`).
  로그인·현재 비밀번호도 30자가 넘으면 Supabase에 보내지 않고 틀린 비밀번호와 같은 문구로 거절
- 회원 탈퇴 `DELETE /api/auth/me`: 비밀번호 확인 → `supabase.auth.admin.delete_user` → 쿠키 삭제. 모든 user_id FK가 `on delete cascade`라 포인트·기록·대화가 같이 지워짐
  (새 테이블에 user_id를 둘 때도 `references auth.users(id) on delete cascade`로 만들 것)
- 로그인이 필요한 API는 `get_current_user(request, response)`로 사용자를 얻는다. (만료 시 refresh 토큰으로 자동 갱신, 미로그인 401)
- 비로그인도 쓸 수 있는 API(챗봇·음성)는 `get_optional_user(request, response)` (미로그인이면 None)
- 오류 원문은 서버 로그(`uvicorn.error`)에만 남기고, 응답에는 정해 둔 한국어 문구만 보낸다.
- client 요청은 `api.ts`: `api()`(JSON), `apiFetch()`(파일 요청 기본, chatApi.ts가 사용), `errorMessage(err, 기본 문구)`(catch에서 화면 문구)
 
## DB (Supabase, 모든 테이블 RLS 활성화 · 서버는 secret 키로 접근)
 
| 테이블 | 칸 | 비고 |
|---|---|---|
| (Supabase Auth) | id(uuid), email, password | 이메일·비밀번호는 Auth가 관리 (bcrypt라 72바이트까지만 의미 있음) |
| `profiles` | user_id(uuid, PK, auth.users 참조, cascade), name, phone(unique, `^010[0-9]{8}$`) | |
| `bins` | id(GENERATED ALWAYS → upsert 불가), name, lat, lng, address, accepts(text[], 받는 품목 pet/can), open_days(`weekdays`/`everyday`), open_hour·close_hour(int), daily_limit(int, 1인당 하루 개수), fill_level(**안 씀**) | 58곳. `load_bins.py`가 채움. 수거 시간은 칸 없이 공통 상수 |
| `recycle_logs` | id, user_id, bin_id, item_type, quantity(>0), points, created_at | 적립 기록 |
| `redemptions` | id, user_id, amount(>0), status(기본 '신청됨'), created_at | 환전 신청 |
| `chat_conversations` | id, user_id(cascade), title(첫 질문 앞 30자), created_at, updated_at | 로그인 사용자 대화. 사용자당 최대 10개, 넘으면 updated_at 오래된 것부터 서버가 삭제 |
| `chat_messages` | id, conversation_id(chat_conversations 참조, cascade), role(`user`/`assistant`), content, has_image(기본 false), image(text, 사진 data URL), created_at | 사진은 대화를 다시 열 때 보여주기용. 목록 API에서는 image 칸을 빼고 조회 |
| `photo_uploads` | id, user_id(cascade), cost(>=0, 무료 0 · 추가 20), created_at | 챗봇 사진 질문 기록 (하루 개수 세기 + 포인트 차감) |
 
- 글자 칸은 모두 `text`(길이 제한 없음) → 길이 제한은 서버 코드가 검사. DB 제약은 전화번호 형식, 개수·금액 > 0, 운영 정보 범위
- 보유 포인트는 저장하지 않고 계산: `recycle_logs.points 합계 - redemptions.amount 합계 - photo_uploads.cost 합계`
- 여러 행을 한 번에 insert할 때 빠진 칸은 기본값이 아니라 null이 된다 (chat_messages.has_image는 꼭 적기)
 
## 서버 API
 
| 방식 | 주소 | 하는 일 |
|---|---|---|
| POST | `/api/auth/register` | 회원가입 `{ email, password, name, phone }` |
| POST | `/api/auth/login` | 로그인 `{ email, password }` |
| POST | `/api/auth/logout` | 로그아웃 |
| GET | `/api/auth/me` | 내 정보 (미로그인 401) |
| PATCH | `/api/auth/me` | 내 정보 수정 `{ name, phone }` (이메일은 변경 불가, 남의 전화번호면 400) |
| POST | `/api/auth/password` | 비밀번호 변경 `{ current_password, new_password }` (현재 비밀번호 확인 후 변경, 쿠키 재발급) |
| DELETE | `/api/auth/me` | 회원 탈퇴 `{ password }` (비밀번호 확인 → 계정 삭제 → cascade로 기록 삭제 → 쿠키 삭제) |
| GET | `/api/bins` | 지도용 자판기 전체 `{ bins[] }` (찬 정도 계산값 + `hours`·`open_now`·`accepts`·`daily_limit`·`address`) |
| GET | `/api/bins/nearby?lat=&lng=&limit=3` | 가까운 자판기 (`distance_km` 포함, 위치 없으면 거리 null). `bins.py`의 `find_nearby_bins()`는 챗봇에서도 재사용 |
| GET | `/api/recycle/info` | 인증 화면용 정보 `{ points(품목별), max_quantity, daily_limit, today_count }` |
| POST | `/api/recycle` | 인증 후 포인트 적립 `{ bin_id, item_type, quantity }` (1~100 정수, 하루 5회, 운영 시간·받는 품목·자판기별 1인당 하루 한도·가득 참 검사. 찬 정도는 저장하지 않고 다음 계산에 반영) |
| GET | `/api/points` | 보유 포인트와 내역 `{ balance, earned, spent, history[] }` (history: `type`이 `earn`/`redeem`/`photo`, 최신순). `get_balance()`는 환전·인증·사진·챗봇에서 재사용 |
| GET | `/api/redemptions/info` | 환전 화면용 `{ balance, min_amount }` |
| POST | `/api/redemptions` | 환전 신청 `{ amount }` (정수 1,000~1,000,000, 잔액 이하) → `{ redemption, balance }` |
| POST | `/api/chat` | 챗봇 `{ message, conversation_id?, history?, image?, lat?, lng? }` → `{ reply, conversation, photo, sources, bins, links }` (sources = RAG 참고 자료, bins = 자판기 함수로 찾은 자판기 → 말풍선 아래 카드, 누르면 `/map?bin=id`, links = 서버가 정한 이동 버튼 `[{label, to}]`. 셋 다 저장 안 함). 로그인: conversation_id로 DB 대화 이어가기. 비로그인: history(최근 10개)로 문맥 전달, 사진 401 |
| GET | `/api/chat/photo-info` | 사진 현황 `{ free_per_day, cost, daily_max, today_count, free_left, next_cost }` (로그인) |
| GET | `/api/chat/conversations` | 대화 목록 (최근 사용순, 최대 10개, 로그인) |
| GET | `/api/chat/conversations/{id}` | 대화 내용 `{ id, title, messages[] }` (본인 것만, 아니면 404) |
| DELETE | `/api/chat/conversations/{id}` | 대화 삭제 |
| GET | `/api/chat/messages/{id}/image` | 올렸던 사진 이미지 (본인 대화만, 아니면 404. 화면 `<img src>`용) |
| POST | `/api/chat/stt` | 녹음 → 글자. form-data `audio` (webm/mp4/mp3/ogg/wav, 3MB) → `{ text }` |
| POST | `/api/chat/tts` | 글자 → mp3. `{ text }` (1,000자). 괄호 안은 빼고, 숫자 뒤 P는 "포인트"로 읽음 |
 
## 기능 규칙
 
- **인증 = 넣기 전에 본인 확인**: 자판기 앞에서 먼저 "누구인지" 인증하고(로그인 세션으로 확인), 그다음 병·캔을 넣는다.
  흐름: 인증 버튼 → 자판기 선택(운영 종료·가득 찬 곳은 선택 불가) → 본인 확인 → 그 자판기가 받는 품목·개수 입력(투입 시뮬레이션) → 서버가 검사·포인트 계산 후 `recycle_logs` 저장.
- **item_type 값**: `pet`(페트병), `can`(캔). 화면 표시 이름은 client `format.ts`의 `ITEM_LABELS`, 서버 안내 문구는 `recycle.py`의 `ITEM_NAMES`.
  유리병(`glass`)은 실제 자판기에 넣기 어려워 11/26 **전부 제외**. 챗봇은 유리병 분리배출 방법만 안내
- **포인트 규칙**: 페트병 10P, 캔 15P (서버 `recycle.py`의 `POINTS`, 홈 `ITEM_POINTS`도 같게). **1P = 1원**. 하루 인증 5회(`DAILY_LIMIT`), 한 번에 최대 100개(`MAX_QUANTITY`), 보유 한도 없음
- **환전**: 최소 1,000P, 1회 최대 1,000,000P, 신청 즉시 차감, 계좌번호는 받지 않음, 실제 입금 없음(화면 안내에 명시).
- **자판기 운영 정보**: 받는 품목은 수퍼빈 실제 자료(54곳 페트병만, 4곳 페트병·캔). 운영 시간(평일 09~18·09~20 / 매일 10~22·09~21 / 24시간)·1인당 하루 개수(50/100/200)는 `load_bins.py`가 이름 씨앗 무작위로 채움(다시 실행해도 같은 값).
  `bins.py`의 `add_status()`가 `hours`(문구)·`open_now`를 붙임. 지도 정보창·인증 목록·챗봇 카드에 표시. 27곳이 평일만 운영 → 시연 시각에 운영 중인 곳 확인
- **찬 정도 시뮬레이션**: DB에 저장하지 않고 `bins.py`의 `add_fill_levels()`가 볼 때마다 계산.
  `자판기별 속도(시간당 0.8~2%, id 씨앗 난수) × 지난 수거(월·수·금·일 10시) 후 시간 + 그 뒤 recycle_logs 넣은 개수 × 1%`, 최대 100.
  지도·홈·챗봇·인증(가득 참 검사)이 모두 이 함수 사용. 수거 요일·시각은 `COLLECT_WEEKDAYS`·`COLLECT_HOUR` (글자 `COLLECT_TIME`과 같이 고칠 것)
- **챗봇**:
  - 분리배출 안내(재활용품, 음식물 쓰레기, 위험 물품). 재활용·ReBin과 관계없는 질문(날씨, 수학 등)은 안내 문구로 거절 (시스템 프롬프트)
  - 가까운 자판기: function calling `get_nearby_bins`. 위치는 모델이 아니라 요청의 lat/lng. 결과에 찬 정도·거리·운영 시간·받는 품목·1인당 개수, 다음 수거 시각 `next_collect`("내일(금요일) 오전 10시", 서버 계산 — 모델이 요일 계산을 틀려서)
  - 내 포인트: function calling `get_my_points` (인자 없음, user_id는 로그인 세션 → `run_tool(name, body, user_id)`). 보유·적립·사용, 최근 적립 3건, 오늘 인증 횟수, 환전 가능. 비로그인은 logged_in false
  - 이동 버튼: `make_links()`가 쓴 함수로 결정. 자판기 → [인증하러 가기](비로그인 [로그인하기]), 포인트 → [포인트 내역 보기](+1,000P 이상 [환전하기], 비로그인 [로그인하기]). 모델은 답에 링크를 쓰지 않음
  - [포인트 제도] 프롬프트: 1P = 1원, 적립 기준·한도, 환전, 사진 질문 비용, 회원 탈퇴 시 삭제, 시연용이라 실제 입금 없음(물을 때만). 숫자는 코드 상수로 채움. ReBin 서비스 질문은 거절하지 않고, 정해지지 않은 건 "아직 정해진 기준이 없어요"
  - **로그인**: 대화 DB 저장(최대 10개, 왼쪽 목록), 사진 가능. **비로그인**: 대화 하나(저장 안 함, 화면이 history 전송), 사진 불가,
    질문·STT·TTS 각각 IP당 하루 20번(`guest_limit.py`, 서버 메모리라 재시작 시 초기화)
  - 사진 질문: **하루 3장 무료, 이후 1장 20P, 하루 최대 10장** (`chat.py` 상수. 사진 1장 비용 약 4~5원, 1P = 1원 기준).
    화면에서 1024px jpg로 줄여 보내고, 서버가 형식·2MB·개수·잔액 검사. **답변 성공 후에만** `photo_uploads` 기록(=차감).
    사진은 `chat_messages.image`에 저장(대화·회원 삭제 시 cascade). 지난 사진은 OpenAI에 다시 보내지 않음(비용)
  - 음성: 마이크 녹음(최대 30초) → `/api/chat/stt` → 입력창에 글자 / 봇 말풍선 듣기 → `/api/chat/tts` → mp3 재생.
    선 아이콘(`components/Icon.tsx`: mic·stop·camera·speaker), 녹음 중 소리 막대(`components/VoiceMeter.tsx`).
    TTS는 `voice.py`의 `speakable()`로 괄호 안 보충 설명을 빼고("ReBin(리빈)" → "ReBin"), 숫자 뒤 P는 "포인트"로 읽음
  - `OPENAI_API_KEY`가 없어도 서버는 켜지고 챗봇·음성만 503 (팀원은 키를 비워 둠)
  - RAG: 질문마다 `rag.search()`로 환경부 지침에서 유사도 0.1 이상 최대 3개를 찾아 `build_messages()`가 [참고 자료] 시스템 메시지로 붙임.
    이전 대화가 있으면 질문 다듬기(교안 query augmentation) 후 "원래 질문 + 다듬은 질문"으로 검색. 사진 질문은 검색 안 함, 함수를 쓴 답은 sources 비움.
    자료 `Server/rag_data/<지역>/*.txt` (세부품목 하나 = chunk 하나, `=====`로 구분, 폴더 이름 = region 꼬리표. 지금은 `national/moe_separation_guide.txt` 환경부 별표1 28개).
    범위는 환경부 지침(전국 공통)만. 지역 자료는 넣지 않기로 결정(11/24). 구청 안내 문구는 자료에 없고 지역마다 다른 항목일 때만.
    자료 수정 시 `Server\venv\Scripts\python Server\build_rag_db.py` 다시 실행(`--test`는 검색만) + 서버 재시작
  - 수익 모델(발표용): 지금은 포인트로 사진 추가, 확장으로 유료 회원·지자체/운영사 제휴 (README "수익 모델" 참고)
 
## 화면
 
- 메뉴(`App.tsx`): 홈, 챗봇, 지도, (로그인 시) 마이페이지, **기타 ▾**(자주 묻는 질문·공지사항·이용약관 펼침, `MORE_LINKS`), 로그인 시 이름·로그아웃 / 비로그인 시 **[로그인 / 회원가입]** 테두리 버튼 하나.
  로그인·회원가입 화면 맨 위에 탭 `components/AuthTabs.tsx`로 서로 오감. 700px 이하는 햄버거 메뉴
- 홈: 소개(제목 "헷갈리면 묻고, 넣으면 쌓이고" + 오른쪽 [리빈봇에게 묻기] 채움·[자판기 찾기] 테두리)
  → 한 줄 막대(로그인: 보유 포인트·환전하기 링크·자판기 인증하기·포인트 내역 / 비로그인: 로그인 안내) → 2단 카드 7:5(왼쪽 가까운 자판기 3곳, 오른쪽 이용 방법 3단계 + 품목별 적립 기준). 800px 이하는 1단.
  소개 버튼은 아래 막대 버튼과 세로 정렬(`.home-hero-actions` margin-right 25px = `.home-bar` 좌우 여백 24px + 테두리 1px)
- 지도(`MapPage.tsx`, 팀원 작성 + 팀장 연결): `GET /api/bins`로 마커(찬 정도별 색), 정보창에 주소·찬 정도·투입 가능·1인당 개수·운영 시간. `/map?bin=번호`면 그 자판기로 이동·정보창(챗봇 카드용)
- 마이페이지 → 내 정보 관리(`/account`): 기본 정보, 비밀번호 변경, 맨 아래 회원 탈퇴 카드(비밀번호 + "확인했어요" 체크 + 확인 창)
- 접속 팝업(`components/OpenPopup.tsx`, App.tsx 맨 아래): "리빈 v1 오픈" [일주일 동안 안 보기](localStorage `rebin-popup-hide-until`) [닫기], 바깥·Esc로도 닫힘
- 푸터(`components/Footer.tsx`, App.tsx의 `<main>` 다음): 소개 + GitHub 아이콘(팀장 프로필) + [데이 | 나이트] + 서비스·내 계정·도움말 링크,
  아래줄 개인정보 처리방침(`/terms#privacy`)·이용약관(`/terms`)·저작권. 색은 `--footer-bg`·`--footer-text`. `#root`를 세로 flex로 해서 짧은 페이지에서도 맨 아래에 붙음
- 로고: `client/src/assets/logo-original.png`(Nano Banana 생성, 흰 배경 원본)에서 흰 배경을 지워 만든 투명 PNG 2개.
  `logo.png`(초록, 상단 메뉴 40px) · `logo-white.png`(흰색, 푸터 52px). 이미지 색은 CSS 변수로 안 바뀌므로 사이트 색을 바꾸면 로고도 다시 만들 것.
  탭 아이콘: `client/public/favicon.svg` 초록(#077139) 둥근 정사각형 + 흰 순환 화살표 두 개가 R을 감싼 모양 (색 변수 적용 안 됨. **SVG 주석 안에 `--` 금지**(파일이 깨져 기본 아이콘이 보임). 바꾸면 `index.html`의 `?v=` 숫자를 올려 브라우저 캐시 무효화)
- 폰트: 본문·사이트 전체 = **엘리스 디지털배움체**(`--font`, `styles.css`의 `@font-face` 400·700, jsdelivr noonnu woff),
  제목 h1·h2 = **주아 Jua**(`--font-title`, `client/index.html`에서 구글 폰트 link, 굵기 하나라 font-weight 400).
  비밀번호 칸만 `--font-system`(맑은 고딕): 엘리스 폰트는 가림 점(●)을 막대(-)처럼 그림. 못 받으면 맑은 고딕. 폰트를 바꿀 때는 변수와 `@font-face`/link만 고치면 됨
- Windows에서 Vite가 같은 파일의 연속 수정 중 마지막을 놓쳐 옛 코드를 내보내는 일이 있음 → 쓰기 전에 정의 먼저, 이상하면 `touch 파일` 또는 client 재시작
- 팀원 담당 파일: `pages/MapPage.tsx`, `pages/Faq.tsx`·`Terms.tsx`·`Notice.tsx`. 이 파일들은 팀원과 상의 없이 크게 바꾸지 않는다.
- **네이버 지도 스크립트는 `client/index.html`에서 이미 불러온다** (`?ncpKeyId=%VITE_NAVER_MAP_CLIENT_ID%`, Vite가 키 값을 채움).
  파라미터 이름은 반드시 `ncpKeyId` (옛 이름 `ncpClientId`는 인증 실패).
  지도 페이지에서는 스크립트를 또 넣지 말고 바로 `new naver.maps.Map(div, {...})`를 쓰면 된다. 타입은 `@types/navermaps` 설치·등록됨.
  NCP 콘솔 Web 서비스 URL에는 `http://localhost` 등록됨(포트 없이). 배포 시 배포 주소 추가
 
## 문서
 
- `README.md` = 프로젝트 개요(동기·요구사항·진행 상황·데이터 출처·일정). 기능이 완료되면 "요구사항과 진행 상황" 표도 갱신
- `docs/팀원-가이드.md` = 팀원 할 일(기능 테스트 체크리스트)·규칙·Claude 무료 버전 사용법
- `docs/환경-구축-가이드.md` = 프로그램 설치·clone·패키지·.env·실행, Windows 전용 (설치·실행 명령이 바뀌면 이 파일을 고칠 것)
- `docs/git-가이드.md` = 최신 코드 받기, 브랜치·커밋·PR
- `docs/claude-프로젝트-소개.md` = 팀원이 무료 Claude 대화에 첨부하는 자료(진행 상황·파일 구조·규칙·코드 모양·API·DB).
  **기능 완료·API 추가·파일 추가 시 이 파일의 진행 상황 표와 API 표도 같이 갱신할 것.**
- `docs/코드-읽기-가이드.md` = 팀장 공부용. 기능별 흐름 그림 + 표(순서·파일·부분·줄 링크·하는 일) + 설명·주석 진행 상황(챗봇 1·2·4·6·7·9(RAG)단계만 설명·주석 완료, 나머지 ⬜).
  기능 추가나 큰 수정으로 줄이 바뀌면 이 문서의 줄 번호도 갱신할 것
 
## 데이터·도구
 
- 자판기: `Server\venv\Scripts\python Server\load_bins.py`가 `data_collection/incheon_bins.json`(이름·주소·좌표) + `incheon_pet_locations.json`(받는 품목)을 DB `bins`에 넣음.
  "[테스트]" 자판기·그 적립 기록 삭제, 같은 이름은 정보만 다시 채움(중복 없음). 인천 58곳만 사용(서울 자료는 안 씀). 필요한 DB 칸 SQL은 파일 맨 위 설명
- 회원: 11/26 회원 전체 삭제(사용자 요청). 지금은 팀장 본인 계정만 있고, 시연도 그 계정으로 함
- 개발용 테스트 회원: `Server\venv\Scripts\python Server\seed_dev.py` (다시 만들기) / `--clean` (지우기). `test@rebin.dev` (비밀번호는 실행할 때 화면에 출력되는 무작위 값, 보유 480P), 적립 기록은 실제 자판기 앞 4곳(id 순). `load_bins.py` 먼저
- GitHub 저장소 `kimminsik03/Generative_AI_Project` (`main`만 있음 — 11/26 feature 브랜치 삭제). `.env`·`venv`·`node_modules`·`chroma_DB` 제외.
  **git 규칙:** 팀장은 브랜치 없이 `main`에 직접 커밋(push 전 동작 확인 + `git pull` 먼저), 팀원은 `feature/작업이름` 브랜치 → PR → 팀장이 Merge.
 
## 진행 상황
 
| 기능 | 상태 |
|---|---|
| 환경 구축, Supabase 연결, 화면 틀 | ✅ 11/17 |
| 회원가입·로그인·내 정보 관리, 홈, 인증, 포인트 내역 | ✅ 11/17 |
| 챗봇(대화 기록·사진·음성) | ✅ 11/20 |
| 챗봇 RAG(환경부 지침), 환전, 디자인 개편, 탭 아이콘 | ✅ 11/24 |
| 지도·FAQ·공지·약관·메뉴 (팀원) → 병합 | ✅ 11/26 |
| 실제 자판기 58곳 DB 연결, 찬 정도 계산, 운영 정보, 유리병 제외 | ✅ 11/26 |
| 챗봇 자판기 카드·이동 버튼·내 포인트·포인트 제도, TTS 개선 | ✅ 11/26 |
| 세션 1시간, 비밀번호 30자, 회원 탈퇴, 로그인/회원가입 탭 | ✅ 11/26 |
| 메뉴 정리, 나이트 모드, 접속 팝업, 푸터 GitHub, 코드 정리 | ✅ 11/26 |
| 기능 테스트 (석민) | ⬜ |
| 기능·코드 이해 (코드 읽기 가이드), 발표 자료 (팀장) | ⬜ |
 
## 일정
 
| 기간 | 팀원 | 팀장 |
|---|---|---|
| 1주 (~11/22) | 자판기 자료 조사, 메뉴·FAQ·약관 페이지 ✅ | 환경 구축, 회원가입·로그인, 홈, 인증·포인트 ✅ |
| 2주 (~11/26) | 지도 ✅ | 챗봇·RAG·환전·디자인, 지도 연결·통합 ✅ |
| 11/27(금) | 팀장과 만남: 기능 테스트 분담, 발표 역할 정하기 | |
| 3주 (11/30~12/11) | 기능 테스트, 시험 준비 | 기능·코드 이해, 발표 자료, 시연 준비 |
| 12/15(화) | 제출 · 시연(팀장 노트북, 로컬) | |
 