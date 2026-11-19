# ReBin (리빈) 프로젝트 안내

재활용 웹사이트. 페트병 자판기 위치·찬 정도를 지도에서 보고, 인증으로 포인트를 쌓고,
분리배출 방법은 챗봇에게 묻는다. 수퍼빈 앱을 벤치마크로 하되 이름·색·문구는 자체 제작.

- 마감: 2026-12-11 (발표)
- 팀: 2명. 팀장(민식)이 서버와 핵심 기능, 팀원(석민)이 지도·자판기 자료·메뉴 페이지 담당
- 실제 자판기와 연동하지 않음. 찬 정도(fill_level), 인증, 환전은 모두 시뮬레이션

## 기술 스택

| 구분 | 기술 |
|---|---|
| client | React 19, TypeScript, Vite 8, react-router-dom, ESLint |
| Server | Python 3.12, FastAPI, Uvicorn |
| DB·로그인 | Supabase (PostgreSQL, Supabase Auth), supabase-py |
| 챗봇 | OpenAI API (`openai` 패키지) |
| 지도 | 네이버 지도 Web Dynamic Map |

## 폴더 구조

```
Generative_AI_Project/
├── .env                  server + client 공용 환경변수 (커밋 금지)
├── .gitignore
├── package.json          실행 명령 통합 (concurrently)
├── scripts/stop-server.ps1
├── Server/               main.py, db.py, venv/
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
7. **색은 `client/src/styles.css` 맨 위 CSS 변수(`--main`, `--bg`, `--text`)로만 쓴다.** 디자인은 마지막 주에 일괄 정리.
8. **코드 스타일**: 한 줄에 한 문장. 짧아도 세미콜론으로 이어 쓰지 않고 줄을 나눈다.

## 로그인 방식 (구현 완료, `Server/auth.py`)

- 서버가 Supabase Auth로 가입·로그인을 처리하고, access token·refresh token을 **HttpOnly 쿠키**(SameSite=Lax)에 저장한다.
- client는 토큰을 직접 다루지 않고, `GET /api/auth/me`로 로그인 상태를 확인한다. (`client/src/auth/`의 `useAuth()`)
- 가입 시 Auth 계정 생성 후 `profiles`에 이름·전화번호를 저장한다. 저장 실패 시 Auth 계정을 삭제(롤백)한다.
- 이메일·전화번호 중복이면 400. 전화번호는 하이픈을 제거해 `01012345678` 형태로 저장한다.
- 이메일 인증 없음(`email_confirm: True`). 이름 1~20자, 비밀번호 6~72자.
- 로그인이 필요한 API는 `get_current_user(request, response)`로 사용자를 얻는다. (만료 시 refresh 토큰으로 자동 갱신, 미로그인 401)
- 오류 원문은 서버 로그(`uvicorn.error`)에만 남기고, 응답에는 정해 둔 한국어 문구만 보낸다.

## DB (Supabase, 모든 테이블 RLS 활성화 · 서버는 secret 키로 접근)

| 테이블 | 칸 | 비고 |
|---|---|---|
| (Supabase Auth) | id(uuid), email, password | 이메일·비밀번호는 Auth가 관리 |
| `profiles` | user_id(uuid, PK, auth.users 참조, cascade), name, phone(unique, `^010[0-9]{8}$`) | |
| `bins` | id, name, lat, lng, fill_level(int, 기본 0, **찬 정도 0~100%**, 화면에도 그대로 "OO% 참"으로 표시) | 수거 시간 칸(`collect_time` 등) 추가 예정 |
| `recycle_logs` | id, user_id, bin_id, item_type, quantity(>0), points, created_at | 적립 기록 |
| `redemptions` | id, user_id, amount(>0), status(기본 '신청됨'), created_at | 환전 신청 (옵션, 생성 여부 확인 필요) |

- 보유 포인트는 저장하지 않고 계산: `recycle_logs.points 합계 - redemptions.amount 합계`

## 서버 주소 초안

| 방식 | 주소 | 하는 일 |
|---|---|---|
| POST | `/api/auth/register` | 회원가입 `{ email, password, name, phone }` |
| POST | `/api/auth/login` | 로그인 `{ email, password }` |
| POST | `/api/auth/logout` | 로그아웃 |
| GET | `/api/auth/me` | 내 정보 (미로그인 401) |
| PATCH | `/api/auth/me` | ✅ 내 정보 수정 `{ name, phone }` (이메일은 변경 불가, 남의 전화번호면 400) |
| POST | `/api/auth/password` | ✅ 비밀번호 변경 `{ current_password, new_password }` (현재 비밀번호 확인 후 변경, 쿠키 재발급) |
| GET | `/api/bins` | 자판기 목록과 찬 정도 (fill_level은 이전 값에서 ±10% 정도로 시뮬레이션) |
| GET | `/api/bins/nearby?lat=&lng=&limit=3` | ✅ 가까운 자판기 (`distance_km` 포함, 위치 없으면 거리 null). `bins.py`의 `find_nearby_bins()`는 챗봇에서도 재사용 |
| GET | `/api/recycle/info` | ✅ 인증 화면용 정보 `{ points(품목별), max_quantity, daily_limit, today_count }` |
| POST | `/api/recycle` | ✅ 인증 후 포인트 적립 `{ bin_id, item_type, quantity }` (quantity 1~100 정수, 하루 5회, 가득 찬 자판기 거부, 넣은 개수만큼 fill_level +1%) |
| GET | `/api/points` | ✅ 보유 포인트와 내역 `{ balance, earned, spent, history[] }` (history: `type`이 `earn`/`redeem`, 최신순). `points.py`의 `get_balance()`는 환전·인증에서 재사용 |
| POST | `/api/chat` | 챗봇 `{ message }` |
| POST | `/api/redemptions` | 환전 신청 `{ amount }` (옵션, 1,000포인트 이상) |

- `/api/health`는 유지, `/api/db-check`는 확인용이므로 제출 전 삭제

## 기능 규칙

- **인증 = 넣기 전에 본인 확인**: 자판기 앞에서 먼저 "누구인지" 인증하고(로그인 세션으로 확인), 그다음 병·캔을 넣는다.
  흐름: 인증 버튼 → 자판기 선택 → (본인 확인) → 품목·개수 입력(투입 시뮬레이션) → 서버가 포인트 계산 후 `recycle_logs` 저장.
  일일 인증 횟수 제한(예: 5회)은 서버에서 검사.
- **item_type 값**: `pet`(페트병), `can`(캔), `glass`(유리병). 화면 표시 이름은 client에서 변환.
- **포인트 규칙 예시**: 페트병 10, 캔 15, 유리병 20 (서버 상수로 관리)
- **환전(옵션)**: 최소 1,000포인트, 신청 즉시 차감, 계좌번호는 받지 않음.
- **챗봇**:
  - 분리배출 안내(재활용품, 음식물 쓰레기, 위험 물품)
  - 현재 위치 기준 가장 가까운 자판기 3곳의 찬 정도·수거 시간 안내 (거리 계산은 서버)
  - 재활용과 관계없는 질문(날씨, 수학 등)은 답하지 않고 안내 문구로 응답 (시스템 프롬프트로 제한)
  - 사진 업로드(옵션): **하루 3장 무료, 이후 포인트로 1장씩 추가**(예: 50P, 서버 상수). 개수 세기·포인트 확인·차감은 모두 서버에서 (11/19 결정).
    포인트 차감 기록은 새 테이블(`user_id ... references auth.users(id) on delete cascade`)에 남기고 `get_balance()` 계산에 포함할 것. 음성(TTS/STT)은 하지 않음
  - 수익 모델(발표용): 지금은 포인트로 사진 추가, 확장으로 유료 회원·지자체/운영사 제휴 (README "수익 모델" 참고)

## 화면

- 메뉴: 홈, 챗봇, 지도, 마이페이지, 로그인 + 햄버거 메뉴(내 정보 관리, 자주하는 질문, 약관 및 정책)
- 홈: 상단 ReBin 로고와 **인증** 버튼, 포인트 카드(보유 포인트, 환전하기, 포인트 내역), 가까운 자판기 요약
- 팀원 담당 파일: `pages/MapPage.tsx`, 메뉴·자주하는 질문·약관 페이지. 이 파일들은 팀원과 상의 없이 크게 바꾸지 않는다.
- 지도는 처음에 JSON 파일(`client/src/data/bins.json`)로 개발하고, 칸 이름을 `bins`와 같게(`name`, `lat`, `lng`, `fill_level`) 맞춘 뒤 `/api/bins`로 교체한다.
- 팀원 새 페이지 주소: 자주하는 질문 `/faq`(`pages/Faq.tsx`), 약관 `/terms`(`pages/Terms.tsx`), 공지사항(옵션) `/notice`(`pages/Notice.tsx`)
- 문서 역할: `README.md` = 프로젝트 개요(동기·요구사항·진행 상황·일정), `docs/팀원-가이드.md` = 팀원 할 일·규칙·Claude 무료 버전용 프롬프트,
  `docs/환경-구축-가이드.md` = 프로그램 설치·clone·패키지·.env·실행, Windows 전용 (설치·실행 명령이 바뀌면 이 파일을 고칠 것),
  `docs/git-가이드.md` = 브랜치·커밋·PR 매일 작업 순서,
  `docs/claude-프로젝트-소개.md` = 팀원이 무료 Claude 대화에 첨부하는 자료(진행 상황·파일 구조·규칙·코드 모양·API).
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
  공용: `client/src/bins.ts`(위치 + 가까운 자판기), `components/FillBar.tsx`(찬 정도 막대), `format.ts`. 환전(`/redeem`)은 아직 `ComingSoon`
- 개발용 임시 데이터: `Server\venv\Scripts\python Server\seed_dev.py` (다시 넣기) / `--clean` (지우기).
  "[테스트]" 자판기 8개 + 테스트 회원 `test@rebin.dev` / `test1234` (보유 480P). 실제 자판기 데이터 넣기 전에 `--clean`.
- 완료(11/18): GitHub 저장소 `kimminsik03/Generative_AI_Project` (Private, `main`). `.env`·`venv`·`node_modules` 제외 확인. 팀원 초대·clone 완료.
  **git 규칙:** 팀장은 `main`에 직접 커밋(push 전 `npm run dev`로 동작 확인 + `git pull` 먼저), 팀원은 `feature/작업이름` 브랜치 → PR → 팀장이 Merge.
  큰 작업(챗봇 등)은 팀장도 브랜치 권장
- 완료(11/17): 내 정보 관리 `/account` (이름·전화번호 수정, 비밀번호 변경). 마이페이지에서 링크. **회원 탈퇴는 팀원 담당**
  (서버에 `DELETE /api/auth/me` 추가 → `get_current_user`로 본인 확인 후 `supabase.auth.admin.delete_user`. 11/18: profiles·recycle_logs·redemptions의 user_id FK를 모두 `on delete cascade`로 변경·확인 완료 → `delete_user` 한 번이면 기록까지 같이 삭제됨.
  새 테이블에 user_id를 둘 때도 `references auth.users(id) on delete cascade`로 만들 것)
  햄버거 메뉴(팀원 담당)에서 "내 정보 관리"는 `/account`로 연결하면 됨
- `.env`에 `OPENAI_API_KEY`(서버), `VITE_NAVER_MAP_CLIENT_ID`(client, 타입은 `client/src/env.d.ts`) 값 입력 완료, 둘 다 동작 확인(11/17)
- **다음 작업: 챗봇** (`POST /api/chat`, OpenAI. `Server\venv\Scripts\python -m pip install openai` 후 requirements.txt에 추가)
