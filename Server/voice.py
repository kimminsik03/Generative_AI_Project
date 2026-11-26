"""음성 API (OpenAI). 챗봇 화면의 🎤(STT), 🔊(TTS) 버튼에서 사용한다.

- STT: 브라우저가 녹음한 파일 → client.audio.transcriptions.create → 글자
- TTS: 봇 답변 글자 → client.audio.speech.create → mp3
- 비로그인 사용자도 쓸 수 있다. 대신 IP당 하루 횟수를 제한한다. (guest_limit.py)
- 녹음 파일과 mp3는 저장하지 않는다.
"""

import logging
import re

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile
from openai import OpenAIError
from pydantic import BaseModel, Field

from ai import STT_MODEL, TTS_MODEL, TTS_VOICE, client
from auth import copy_cookies, get_optional_user
from guest_limit import check_guest_limit

router = APIRouter(prefix="/api/chat", tags=["voice"])
log = logging.getLogger("uvicorn.error")

AUDIO_MAX_BYTES = 3 * 1024 * 1024  # 30초 녹음이면 보통 1MB 이하
TTS_TEXT_MAX = 1000

# 브라우저 녹음 형식 → OpenAI가 알아보는 파일 확장자 (크롬·엣지: webm, 사파리: mp4)
AUDIO_EXTENSIONS = {
    "audio/webm": "webm",
    "audio/mp4": "mp4",
    "audio/mpeg": "mp3",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
}

# TTS 말투 지시 (gpt-4o-mini-tts는 instructions로 말투를 바꿀 수 있다)
TTS_INSTRUCTIONS = """목소리: 에너지 넘치고 경쾌하며 힘을 북돋아 주는 목소리. 열정과 동기를 전달한다.
끊어 읽기: 짧고 힘 있게 끊어 읽고, 적절한 곳에서 잠깐 멈춰 신나는 분위기와 명확함을 유지한다.
전달: 빠르고 역동적인 속도로, 끝을 올리는 억양으로 흐름을 살려 듣는 사람이 계속 집중하게 한다.
표현: 행동을 이끄는 직접적인 말투로, 듣는 사람이 바로 실천하도록 응원한다.
분위기: 긍정적이고 활기차며 자신감을 주어, 격려받고 해냈다는 느낌을 준다.
언어: 자연스러운 한국어 발음으로 읽는다."""


# TTS로 들어오는 값 검사 (1단계 ChatBody와 같은 방식). 읽을 글자 1~1000자 (비용이 글자 수에 비례)
# 괄호와 그 안의 글자: "ReBin(리빈)" → "ReBin". 답에 "(리빈)", "(1개 10P)" 같은 보충 설명이 있으면 두 번 읽혀서 뺀다 (11/26)
PAREN_RE = re.compile(r"\s*[(（][^()（）]*[)）]")
# 숫자 바로 뒤의 P(포인트 단위): "480P", "1,000 P" → "480포인트". 뒤에 영어가 이어지면(예: 1PET) 단위가 아니라 그대로 둔다 (11/26)
POINT_RE = re.compile(r"(?<=\d)\s?P(?![A-Za-z])")


def speakable(text: str) -> str:
    """TTS로 읽을 글자. 괄호 부분을 빼고(비면 원래 글자), 숫자 뒤의 P는 "포인트"로 읽게 바꾼다."""
    cleaned = PAREN_RE.sub("", text).strip() or text
    return POINT_RE.sub("포인트", cleaned)


class TtsBody(BaseModel):
    text: str = Field(min_length=1, max_length=TTS_TEXT_MAX)


# ===== 🎤 음성 입력 (6단계 STT: 말 → 글): POST /api/chat/stt =====
# 화면: client/src/chatApi.ts speechToText() 가 녹음 파일을 form-data로 보낸다
# 보내온 것: 녹음 파일 / 돌려주는 것: JSON { "text": "건전지 어떻게 버려?" }
# audio: UploadFile = File(...)  → "form-data에서 audio라는 이름의 파일을 받아라"
#   (화면의 form.append("audio", ...)와 이름이 같아야 함. 파일을 받으려면 python-multipart 패키지 필요)
@router.post("/stt")
async def speech_to_text(request: Request, response: Response, audio: UploadFile = File(...)):
    # (가) 누구인지 확인. 비로그인이면 None (4단계)
    user = get_optional_user(request, response)

    # (나) 형식 검사. 파일 종류 표시(content_type)에서 ";" 앞부분만 잘라 허용 목록(AUDIO_EXTENSIONS)에 있는지 본다
    content_type = (audio.content_type or "").split(";")[0].strip()  # "audio/webm;codecs=opus" → "audio/webm"
    extension = AUDIO_EXTENSIONS.get(content_type)
    if extension is None:
        raise HTTPException(400, "지원하지 않는 녹음 형식이에요.")

    # (다) 크기 검사. 최대 3MB + 1바이트까지만 읽는다
    #     누가 아주 큰 파일을 보내도 전부 읽지 않고, 그만큼 읽혔다면 3MB를 넘은 것이므로 거절 (서버 메모리 보호)
    data = await audio.read(AUDIO_MAX_BYTES + 1)
    if len(data) > AUDIO_MAX_BYTES:
        raise HTTPException(400, "녹음이 너무 길어요. 30초 안으로 말해 주세요.")
    if not data:
        raise HTTPException(400, "녹음된 소리가 없어요.")
    # 비로그인이면 하루 횟수 확인 (guest_limit.py, 질문과 따로 셈)
    # 형식·크기 검사를 먼저 하고 여기서 세므로, 잘못된 파일로 실패한 요청은 횟수가 줄지 않는다
    if user is None:
        check_guest_limit(request, "stt", "음성 입력")

    # (라) OpenAI로 받아쓰기 (수업에서 쓴 client.audio.transcriptions.create)
    try:
        result = client.audio.transcriptions.create(
            model=STT_MODEL,  # gpt-4o-mini-transcribe (ai.py)
            # (파일 이름, 파일 내용, 형식). OpenAI는 파일 이름 끝(.webm 등)을 보고 형식을 판단하므로 (나)의 확장자를 붙인다
            file=(f"voice.{extension}", data, content_type),
            language="ko",  # 한국어라고 알려 주면 더 정확하다
        )
    except OpenAIError:
        # 원문은 서버 로그에만, 화면에는 한국어 문구만 (1단계 ask_model_safely와 같은 이유)
        log.exception("STT 실패")
        raise HTTPException(503, "음성을 글자로 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.")

    # (마) 받아쓴 글자를 돌려준다. 녹음 파일은 저장하지 않고 여기서 버려진다
    #     → 화면은 이 글자를 입력창에 넣는다 (바로 전송하지 않음)
    text = result.text.strip()
    if not text:
        raise HTTPException(400, "말소리를 알아듣지 못했어요. 다시 말해 주세요.")
    return {"text": text}


# ===== 🔊 음성 듣기 (7단계 TTS: 글 → 말): POST /api/chat/tts =====
# 화면: client/src/chatApi.ts textToSpeech() 가 봇 답변 글자를 JSON으로 보낸다
# 보내온 것: JSON { "text": "..." } (TtsBody로 1~1000자 검사) / 돌려주는 것: mp3 파일
@router.post("/tts")
def text_to_speech(body: TtsBody, request: Request, response: Response):
    # (가) 비로그인이면 하루 횟수 확인 (guest_limit.py, 질문·음성 입력과 따로 셈)
    if get_optional_user(request, response) is None:
        check_guest_limit(request, "tts", "음성 듣기")

    # (나) OpenAI로 음성 만들기 (수업에서 쓴 client.audio.speech.create)
    try:
        result = client.audio.speech.create(
            model=TTS_MODEL,  # gpt-4o-mini-tts (ai.py)
            voice=TTS_VOICE,  # 목소리(사람): "cedar" (ai.py)
            input=speakable(body.text),  # 읽을 글자 (괄호 안 보충 설명은 빼고)
            instructions=TTS_INSTRUCTIONS,  # 말투 지시 (위의 활기찬 말투). 목소리와 따로 정할 수 있다
            response_format="mp3",  # mp3 파일로 받기
        )
    except OpenAIError:
        log.exception("TTS 실패")
        raise HTTPException(503, "음성을 만들지 못했어요. 잠시 후 다시 시도해 주세요.")

    # (다) mp3를 그대로 돌려준다.
    #     1단계처럼 dict를 return하면 FastAPI가 JSON으로 바꿔 주지만, 이건 파일이라 Response를 직접 만든다
    #     media_type="audio/mpeg" = "이건 mp3예요"라는 표시. mp3는 저장하지 않는다
    # get_optional_user가 토큰을 갱신했을 수 있으므로 그 쿠키를 새 응답에도 옮긴다.
    # (Response를 새로 만들면 response에 붙어 있던 새 쿠키가 빠지기 때문 → auth.py copy_cookies)
    audio = Response(content=result.content, media_type="audio/mpeg")
    copy_cookies(response, audio)
    return audio
