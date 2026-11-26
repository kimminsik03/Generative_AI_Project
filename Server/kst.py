"""한국 시간 도우미 (여러 파일 공용).

DB(Supabase)는 시간을 UTC로 저장한다. "오늘", "수거 요일"처럼 날짜를 따질 때는 한국 시간으로 맞춰야
밤 12시~오전 9시 사이에 날짜가 하루 어긋나지 않는다.
쓰는 곳: bins.py(수거 시간), recycle.py(오늘 인증 횟수), chat.py(오늘 사진 개수·요일), guest_limit.py(비로그인 하루 횟수)
"""

from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))  # 한국 시간 = UTC+9


def today_start() -> str:
    """오늘 한국 시간 0시 (ISO 문자열). DB에서 "오늘 기록"을 고를 때 .gte("created_at", today_start())"""
    return datetime.now(KST).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
