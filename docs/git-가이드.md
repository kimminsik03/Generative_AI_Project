# 🌱 git 가이드: 클론부터 작업까지

처음 프로젝트를 받는 순간부터, 매일 작업하고 올리는 방법까지 **순서대로** 정리했습니다.
한 단계가 끝날 때마다 **✅ 성공 표시**를 확인하고 다음으로 넘어가세요.

| 파트 | 언제 | 바로가기 |
|---|---|---|
| 1 | 처음 한 번: 받기 · 설치 · 실행 | [1부. 처음 시작하기](#1부-처음-시작하기-한-번만) |
| 2 | 작업할 때마다 | [2부. 매일 작업하는 순서](#2부-매일-작업하는-순서) |
| 3 | 막혔을 때 | [3부. 자주 막히는 상황](#3부-자주-막히는-상황) |

> [!IMPORTANT]
> **우리 팀 규칙**
> - **팀원:** `main`에서 직접 작업하지 않습니다. 작업마다 `feature/작업이름` 브랜치를 만들고, 끝나면 Pull Request(PR)로 올립니다.
> - **팀장:** PR을 확인하고 `main`에 합칩니다(Merge).

---

## 1부. 처음 시작하기 (한 번만)

### 1. 초대 수락

GitHub 알림이나 이메일로 온 **저장소 초대(Collaborator)를 수락**합니다. 비공개 저장소라서 수락해야 받을 수 있습니다.

### 2. 프로젝트 받기 (clone)

VS Code에서 `터미널 → 새 터미널`(`` Ctrl + ` ``)을 열고, 프로젝트를 둘 폴더로 이동한 뒤 입력합니다.

```powershell
git clone https://github.com/kimminsik03/Generative_AI_Project.git
```

✅ `Generative_AI_Project` 폴더가 생기면 성공. 처음이면 GitHub 로그인 창이 뜰 수 있습니다.

### 3. VS Code로 열기

**파일 → 폴더 열기** → `Generative_AI_Project` 선택 → **터미널 → 새 터미널**

✅ 터미널 맨 앞이 `...\Generative_AI_Project>`로 끝나면 OK. **아래 명령은 전부 여기서** 입력합니다.

### 4. git에 내 이름 등록 (컴퓨터에 한 번)

```powershell
git config --global user.name "내 이름"
git config --global user.email "GitHub에 가입한 이메일"
```

커밋에 누가 작업했는지 기록하는 용도입니다. 안 하면 첫 커밋 때 `Please tell me who you are` 오류가 납니다.

### 5. 프로그램 확인

```powershell
node -v
python --version
```

✅ `v22.x` 이상, `Python 3.12.x`가 나오면 OK

명령이 없다고 나오거나 Microsoft Store가 열리면 설치가 필요합니다.
- [Node.js](https://nodejs.org) (LTS)
- [Python 3.12](https://www.python.org/downloads/): 설치 첫 화면에서 **"Add python.exe to PATH" 꼭 체크**

설치 후에는 **터미널을 새로 열고** 다시 확인합니다.

### 6. 화면(React) 패키지 설치

```powershell
npm install
npm --prefix client install
```

✅ 마지막에 `added ... packages`가 나오면 성공 (1~2분). `warn`, `vulnerabilities` 문구는 무시해도 됩니다.

### 7. 서버(Python) 가상환경 · 패키지 설치

```powershell
python -m venv Server\venv
Server\venv\Scripts\python -m pip install -r Server\requirements.txt
```

✅ 첫 줄은 아무 출력 없이 끝나는 게 정상, 둘째 줄 마지막에 `Successfully installed ...`가 나오면 성공

> [!CAUTION]
> 그냥 `pip install`로 설치하면 안 됩니다. 꼭 위 명령 그대로 입력하세요.

### 8. `.env` 만들기

```powershell
copy .env.example .env
```

왼쪽 파일 목록에서 `.env`를 열고, **팀장에게 받은 값**을 `=` 뒤에 붙여 넣은 뒤 `Ctrl + S`로 저장합니다.

```
SUPABASE_URL=받은값
SUPABASE_KEY=받은값
OPENAI_API_KEY=
VITE_NAVER_MAP_CLIENT_ID=받은값
```

- `=` 앞뒤에 띄어쓰기를 넣지 마세요.
- `OPENAI_API_KEY`는 비워 둡니다.
- `.env`는 GitHub에 올라가지 않습니다. **키 값을 카톡방이나 Claude 대화에 붙여넣지 마세요.**

### 9. 실행

```powershell
npm run dev
```

✅ `[server]`, `[client]` 줄이 섞여 나오고 `Local: http://localhost:5173/`이 보이면 성공. 방화벽 허용 창이 뜨면 "허용"을 누르세요.

### 10. 화면 테스트

1. 브라우저에서 **http://localhost:5173** 을 엽니다.
2. **로그인** → `test@rebin.dev` / `test1234`
3. ✅ 홈에 **"테스트회원님의 보유 포인트 480 P"** 가 보이면 **설정 완료** 🎉

**끌 때:** 터미널에서 `Ctrl + C` → `일괄 작업을 끝내시겠습니까 (Y/N)?`에 `Y`

> [!NOTE]
> DB(Supabase)는 팀장과 **같은 곳을 같이 씁니다.** 테스트로 가입하거나 적립한 내용은 팀장 화면에도 보입니다.

---

## 2부. 매일 작업하는 순서

```
① main 최신으로 → ② 브랜치 만들기 → ③ 작업 → ④ 커밋 → ⑤ push → ⑥ PR → ⑦ 팀장 Merge → ①로
```

### ① 작업 전: 최신 코드 받기

```powershell
git switch main
git pull
```

다른 사람이 합친 코드를 먼저 받아야 합니다. **작업을 시작할 때는 항상 이 두 줄부터.**

받은 코드에 새 패키지가 추가됐을 수 있으니, 실행이 안 되면 1부의 [6번](#6-화면react-패키지-설치)·[7번](#7-서버python-가상환경--패키지-설치) 설치 명령을 다시 실행하세요.

### ② 작업용 브랜치 만들기

```powershell
git switch -c feature/작업이름
```

| 작업 | 브랜치 이름 예 |
|---|---|
| 자판기 자료 | `feature/bins-data` |
| 햄버거 메뉴 · 자주하는 질문 · 약관 | `feature/menu` |
| 지도 | `feature/map` |
| 회원 탈퇴 | `feature/withdraw` |

✅ VS Code **왼쪽 아래**가 `main` → `feature/작업이름`으로 바뀌면 성공

> [!TIP]
> 왼쪽 아래 브랜치 이름을 **항상 확인하는 습관**을 들이세요. `main`이라고 떠 있으면 작업하지 말고 브랜치부터 만드세요.

### ③ 작업하기

[팀원 가이드](팀원-가이드.md)의 해당 섹션을 보면서 진행합니다. `npm run dev`를 켜 둔 채로 저장하면 브라우저에 바로 반영됩니다.

### ④ 커밋 (중간 저장)

기능 하나가 동작할 때마다 저장합니다.

```powershell
git add .
git commit -m "자주하는 질문 페이지 추가"
```

- 커밋은 **내 컴퓨터에만** 저장됩니다. 자주 해도 괜찮습니다.
- 메시지는 **무엇을 했는지** 한 줄로 씁니다.

### ⑤ GitHub에 올리기 (push)

```powershell
git push -u origin feature/작업이름
```

`-u`는 **그 브랜치를 처음 올릴 때만** 붙입니다. 이후에는 `git push`만 쓰면 됩니다.

### ⑥ Pull Request(PR) 만들기

1. GitHub 저장소 페이지에 노란 **Compare & pull request** 버튼이 뜹니다. 그걸 누르세요.
2. 제목에 한 일을 적습니다. 예: `햄버거 메뉴, 자주하는 질문, 약관 페이지`
3. **Create pull request**를 누르고, 팀장에게 **"PR 올렸어요"** 라고 알립니다.

PR을 올린 뒤에 고칠 게 생기면, 같은 브랜치에서 고치고 커밋 → `git push`만 하면 됩니다. PR에 자동으로 추가됩니다.

### ⑦ 팀장: 확인하고 합치기 (Merge)

1. 저장소 **Pull requests** 탭 → 해당 PR → **Files changed**에서 바뀐 코드를 확인합니다.
2. 문제없으면 **Merge pull request** → **Confirm merge**
3. 팀장 컴퓨터에서 `git pull`을 하면 합쳐진 코드가 들어옵니다.

### ⑧ 다음 작업

```powershell
git switch main
git pull
git switch -c feature/다음작업
```

합쳐진 최신 `main`을 받고 새 브랜치로 시작합니다. 다 쓴 브랜치는 GitHub PR 화면의 **Delete branch**로 지워도 됩니다.

---

## 3부. 자주 막히는 상황

| 상황 | 해결 |
|---|---|
| **`main`에서 작업해 버렸다** (아직 커밋 전) | `git switch -c feature/작업이름`을 실행하면 고친 내용이 **그대로** 새 브랜치로 옮겨집니다 |
| **`main`에 커밋까지 해 버렸다** | push하지 말고 팀장에게 알리기 |
| `Please tell me who you are` | 1부 [4번](#4-git에-내-이름-등록-컴퓨터에-한-번)의 이름·이메일 등록 |
| `git push` 했더니 `rejected` | 다른 사람이 먼저 올린 것. `git pull` 후 다시 `git push` |
| PR에 **This branch has conflicts** | 같은 파일을 동시에 고친 것. 직접 해결하지 말고 팀장과 같이 보기 |
| `Your local changes would be overwritten` (`git pull`·`git switch` 할 때) | 저장 안 한 변경이 있음. 먼저 `git add .` → `git commit -m "작업 중"` 후 다시 시도 |
| 지금 어느 브랜치인지 모르겠다 | `git branch`를 입력하면 `*` 표시가 현재 브랜치 (또는 VS Code 왼쪽 아래) |
| 무엇이 바뀌었는지 보고 싶다 | `git status` (바뀐 파일 목록), VS Code 왼쪽 **소스 제어** 아이콘 |
| 실행 오류 (`ModuleNotFoundError` 등) | [팀원 가이드의 문제 해결](팀원-가이드.md#-문제-해결) 참고 |
| 그 밖에 | 터미널 화면을 **그대로 캡처**해서 팀장에게 |

> [!TIP]
> 명령어가 부담스러우면 VS Code 왼쪽 **소스 제어**(가지 모양 아이콘)에서 커밋과 push를, 왼쪽 아래 브랜치 이름을 눌러 브랜치 만들기·바꾸기를 버튼으로 할 수 있습니다.
