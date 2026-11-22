"""OpenAI 클라이언트와 모델 이름 (챗봇·음성 공용).

- OPENAI_API_KEY는 서버 전용. (client 코드나 VITE_ 변수에 절대 넣지 않는다)
- 키가 없어도 서버는 켜진다. 챗봇·음성 요청만 503 안내 문구로 실패한다. (팀원은 키를 비워 둠)
- 모델은 .env에서 바꿀 수 있다. 없으면 아래 기본값을 쓴다.
- 이 파일은 서버가 켜질 때 한 번 실행된다. chat.py와 voice.py가 여기의 client를 가져다 쓴다.
"""

import logging
import os

from openai import OpenAI

import db  # noqa: F401  db.py가 루트 .env를 불러온다

log = logging.getLogger("uvicorn.error")  # 서버 터미널에 기록을 남기는 도구

# .env 파일의 OPENAI_API_KEY 값을 읽는다
api_key = os.environ.get("OPENAI_API_KEY")
if not api_key:
    log.warning("OPENAI_API_KEY가 없어 챗봇·음성 기능은 동작하지 않습니다.")

# OpenAI에 요청을 보내는 연결 도구. 키가 없으면 가짜 키("not-set")로 만들어서 서버는 켜지게 한다
# (실제로 질문하면 OpenAI가 거절 → chat.py의 ask_model_safely()가 안내 문구로 바꿔서 화면에 보냄)
client = OpenAI(api_key=api_key or "not-set")

# 사용할 모델 이름. .env에 OPENAI_MODEL=... 이 있으면 그 값, 없으면 오른쪽 기본값
CHAT_MODEL = os.environ.get("OPENAI_MODEL", "gpt-5.4-mini")  # 채팅·사진 질문
STT_MODEL = os.environ.get("OPENAI_STT_MODEL", "gpt-4o-mini-transcribe")  # 말 → 글
TTS_MODEL = os.environ.get("OPENAI_TTS_MODEL", "gpt-4o-mini-tts")  # 글 → 말
TTS_VOICE = "cedar"  # 11/20 여러 목소리 비교 후 선택
