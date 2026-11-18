import os
from pathlib import Path

from dotenv import load_dotenv
from supabase import Client, ClientOptions, create_client

# 프로젝트 루트(d:\Generative_AI_Project\.env)를 server/client 공용으로 사용
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

url = os.environ.get("SUPABASE_URL")
key = os.environ.get("SUPABASE_KEY")

if not url or not key:
    raise RuntimeError("루트 .env에 SUPABASE_URL / SUPABASE_KEY가 없습니다.")

# 관리자용 공용 클라이언트 (secret 키). 로그인 같은 "세션이 바뀌는" 작업에는 쓰지 말 것.
supabase = create_client(url, key)


def new_client() -> Client:
    """로그인/토큰 갱신용 일회성 클라이언트.

    sign_in 등을 하면 클라이언트 내부 세션이 바뀌므로, 요청마다 새로 만들어
    사용자끼리 세션이 섞이거나 관리자 클라이언트가 오염되지 않게 한다.
    """
    return create_client(
        url,
        key,
        options=ClientOptions(auto_refresh_token=False, persist_session=False),
    )
