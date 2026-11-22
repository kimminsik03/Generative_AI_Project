"""비로그인 사용자 하루 사용 횟수 제한 (OpenAI 비용 보호).

- IP 기준으로 기능(kind)별로 따로 센다. 예: "chat", "stt", "tts"
- 서버 메모리에만 두므로 서버를 재시작하면 초기화된다.
- 쓰는 곳: chat.py(질문), voice.py(음성 입력·듣기). 로그인 사용자는 이 제한을 받지 않는다.

왜 IP인가: 로그인하지 않았으니 "누구"인지 알 수 없어서, 대신 "어느 컴퓨터(인터넷 주소)"인지로 센다.
알아 둘 한계:
- 개발 중에는 Vite 프록시를 거쳐서 모든 요청이 127.0.0.1(내 컴퓨터)로 보인다 → 같이 테스트하면 20번을 나눠 씀
- 같은 와이파이(학교 등)를 쓰는 사람들은 IP가 같을 수 있다
"""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request

GUEST_DAILY_LIMIT = 20  # 기능별 하루 횟수
KST = timezone(timedelta(hours=9))  # 한국 시간 (UTC+9). 자정 기준을 한국 시간으로 맞추려고

# 기록장: {(기능, IP): (날짜, 횟수)}
# 예: {("chat", "123.45.67.89"): ("2026-11-22", 3),
#      ("tts",  "123.45.67.89"): ("2026-11-22", 1)}
# 같은 IP라도 질문·음성 입력·음성 듣기를 따로 센다
guest_counts: dict[tuple[str, str], tuple[str, int]] = {}


def check_guest_limit(request: Request, kind: str, label: str) -> None:
    """횟수를 넘었으면 429, 아니면 1 증가. label은 안내 문구에 쓰는 기능 이름(예: "질문")

    kind: 기록장의 열쇠로 쓰는 기능 이름 ("chat", "stt", "tts")
    """
    # 1) 요청을 보낸 컴퓨터의 IP
    ip = request.client.host if request.client else "unknown"
    # 2) 오늘 날짜 (한국 시간) 예: "2026-11-22"
    today = datetime.now(KST).date().isoformat()
    # 3) 기록 꺼내기. 처음 온 IP면 (오늘, 0번)
    day, count = guest_counts.get((kind, ip), (today, 0))
    # 4) 기록이 어제 날짜면 오늘은 0부터 다시 (자정에 따로 지우는 작업 없이, 요청이 올 때 날짜로 판단)
    if day != today:
        count = 0
    # 5) 이미 20번 썼으면 여기서 멈춤. 429 = "요청이 너무 많음"
    if count >= GUEST_DAILY_LIMIT:
        raise HTTPException(
            429,
            f"로그인하지 않으면 {label} 기능은 하루 {GUEST_DAILY_LIMIT}번까지 쓸 수 있어요. 로그인하고 계속 이용해 주세요.",
        )
    # 6) 통과하면 1 늘려서 저장
    guest_counts[(kind, ip)] = (today, count + 1)
