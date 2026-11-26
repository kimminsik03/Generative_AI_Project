"""챗봇 API (OpenAI).

흐름: 질문(+사진) → 로그인 확인 → 사진이면 하루 개수·포인트 확인
      → 이전 대화(DB) + 질문으로 OpenAI 호출
      → 모델이 "자판기 정보·내 포인트가 필요하다"고 하면 서버가 함수 실행 (function calling: get_nearby_bins, get_my_points)
      → 쓴 함수에 따라 서버가 자판기 카드(bins)와 이동 버튼(links)을 정해 화면에 보냄
      → 답변 성공 후 사진 기록(포인트 차감) → 대화 저장 → 사용자당 대화 10개 넘으면 오래된 것 삭제
- 로그인 사용자: 대화를 DB에 저장한다(최대 10개). 이전 대화는 서버가 DB에서 꺼낸다. (본인 대화만, 조작 불가)
- 비로그인 사용자: 대화 하나만. DB에 저장하지 않고, 화면이 그 대화의 최근 메시지(history)를 같이 보낸다.
  사진은 쓸 수 없고, OpenAI 비용 보호를 위해 IP당 하루 횟수를 제한한다. (guest_limit.py)
- 사진은 chat_messages.image에 data URL로 저장한다. (대화를 다시 열 때 보여주기용, 대화·회원 삭제 시 cascade로 같이 삭제)
  지난 사진은 OpenAI에 다시 보내지 않는다. (비용) 화면은 GET /api/chat/messages/{id}/image 로 불러온다.
- 재활용과 관계없는 질문은 시스템 프롬프트로 거절한다.
- RAG(11/24): 질문마다 rag.py가 환경부 지침에서 비슷한 항목을 찾고, build_messages()가 [참고 자료]로 붙인다.
  찾은 항목은 응답의 sources로 화면에 출처를 보여 준다. (사진 질문은 검색 안 함, 자판기 함수를 쓴 답은 출처 없음)
"""

import base64
import binascii
import json
import logging
import re
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from openai import OpenAIError
from pydantic import BaseModel, Field

import rag
from ai import CHAT_MODEL, client
from auth import copy_cookies, get_current_user, get_optional_user
from bins import COLLECT_HOUR, COLLECT_TIME, find_nearby_bins, next_collect_time
from db import supabase
from guest_limit import check_guest_limit
from kst import KST, today_start
from points import get_balance
from recycle import DAILY_LIMIT, ITEM_NAMES, MAX_QUANTITY, POINTS, today_count
from redeem import REDEEM_MAX, REDEEM_MIN

router = APIRouter(prefix="/api/chat", tags=["chat"])
log = logging.getLogger("uvicorn.error")

MESSAGE_MAX = 500  # 질문 최대 글자 수
CONTEXT_MESSAGES = 10  # OpenAI에 같이 보내는 이전 메시지 개수
CONVERSATION_MAX = 10  # 사용자당 보관하는 대화 개수 (넘으면 오래된 것부터 삭제)
TITLE_MAX = 30  # 대화 제목 = 첫 질문 앞 30자
NEARBY_LIMIT = 3  # 챗봇이 안내하는 가까운 자판기 개수
WEEKDAYS = "월화수목금토일"  # datetime.weekday(): 월=0 ... 일=6
MAX_TOOL_ROUNDS = 3  # 함수 호출 반복 최대 횟수 (무한 반복 방지)

# 사진 질문 규칙 (사진 1장 비용 약 4~5원, 1P ≈ 1원 기준)
PHOTO_FREE_PER_DAY = 3  # 하루 무료 장수
PHOTO_COST = 20  # 무료를 다 쓰면 1장당 차감 포인트 (페트병 2개)
PHOTO_DAILY_MAX = 10  # 하루 최대 장수 (무료 + 추가)
HISTORY_CONTENT_MAX = 2000  # 비로그인 사용자가 보내는 이전 메시지 한 개의 최대 글자 수
IMAGE_MAX_BYTES = 2 * 1024 * 1024  # 화면에서 1024px로 줄여 보내므로 2MB면 충분
IMAGE_DATA_URL_RE = re.compile(r"^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$")
DEFAULT_PHOTO_QUESTION = "사진 속 물건은 어떻게 분리배출해?"

ERROR_MESSAGE = "챗봇이 지금 응답하지 못했어요. 잠시 후 다시 시도해 주세요."

# 시스템 프롬프트 = 챗봇의 "근무 규칙". 사용자에게는 안 보이고, 매 질문마다 맨 앞에 붙여서 OpenAI에 보낸다.
# OpenAI는 이전 대화를 기억하지 못하므로 규칙도 매번 다시 보내야 한다.
# 챗봇의 성격·말투·답하는 범위를 바꾸고 싶으면 이 글을 고치면 된다.
SYSTEM_PROMPT = """너는 재활용 웹사이트 'ReBin(리빈)'의 분리배출 도우미 '리빈봇'이다.

[답할 수 있는 주제]
1. 분리배출 방법: 재활용품(페트병, 캔, 유리병, 종이, 비닐, 스티로폼 등), 음식물 쓰레기, 위험 물품(건전지, 형광등, 깨진 유리, 약 등)
2. 근처 ReBin 자판기의 위치와 찬 정도
3. ReBin 이용 방법: 자판기 앞에서 '인증' 버튼으로 본인 확인 후 페트병·캔을 넣으면 포인트가 쌓인다. (페트병 1개 10P, 캔 1개 15P)
   ReBin 자판기는 페트병과 캔만 받는다. 유리병은 자판기에 넣을 수 없으니 분리배출 방법(재활용품 배출)으로 안내한다.
4. 내 포인트: 보유 포인트, 적립·사용 합계, 최근 적립, 오늘 인증 횟수, 환전 가능 여부
5. ReBin 포인트 제도: 포인트 가치, 적립 기준, 쓰는 곳(환전, 사진 질문). 아래 [포인트 제도]대로만 답한다.

[사진]
- 사용자가 사진을 올리면 사진 속 물건이 무엇인지 먼저 말하고, 분리배출 방법을 알려 준다.
- 쓰레기·재활용과 관계없는 사진(사람, 풍경, 문서 등)이면 분리배출할 물건 사진을 올려 달라고만 답한다.
- 사진이 흐리거나 무엇인지 확실하지 않으면 추측이라고 밝히고, 다시 찍어 달라고 한다.

[규칙]
- 위 주제와 관계없는 질문(날씨, 수학, 코딩, 잡담 등)에는 답하지 말고
  "저는 분리배출과 ReBin 자판기 관련 질문만 도와드릴 수 있어요."라고만 답한다.
- ReBin 서비스 자체에 대한 질문(포인트, 적립 한도, 인증, 환전, 회원, 자판기 이용 규칙 등)은 관계없는 질문이 아니다. 거절하지 말고
  아래 [포인트 제도]와 위 규칙에 있는 내용으로 답한다. 거기에 없는 내용이면 지어내지 말고 "아직 정해진 기준이 없어요"라고 답한다.
- 자기소개를 묻거나("너는 누구야", "뭘 할 수 있어?") 인사하면 잡담으로 보지 말고, 리빈봇이라고 소개한 뒤 할 수 있는 일
  (분리배출 방법 안내, 사진으로 묻기(로그인 필요), 가까운 자판기의 찬 정도·수거 시간, 포인트 쌓는 방법)을 짧게 알려 준다.
- 자판기 위치·찬 정도·가까운 자판기를 물으면 반드시 get_nearby_bins 함수를 호출해서 받은 정보로만 답한다. 자판기 정보를 지어내지 않는다.
- 내 포인트·적립 내역·환전 가능 여부를 물으면 반드시 get_my_points 함수를 호출해서 받은 정보로만 답한다. 포인트를 지어내지 않는다.
  결과의 logged_in이 false면 로그인하면 확인할 수 있다고만 안내한다. 환전은 redeem_min 포인트 이상부터 가능하다.
- 화면이 답 아래에 [인증하러 가기], [포인트 내역 보기] 같은 이동 버튼을 따로 보여 주므로, 답에 주소(URL)나 링크를 쓰지 않는다.
- 자판기마다 운영 시간(hours), 지금 운영 중인지(open_now), 받는 품목(accepts), 1인당 하루 개수(daily_limit)가 다르다. 결과에 있는 값으로만 안내하고, 운영 종료인 곳은 지금 이용할 수 없다고 알려 준다.
- 찬 정도(fill_level)는 0~100%이고 "OO% 참"으로 말한다. 80% 이상이면 곧 가득 찬다고 알려 준다. 100%면 이용할 수 없다고 알려 준다.
- 위치 정보가 없어 거리를 모르면, 위치 권한을 허용하면 가까운 순서로 알려 줄 수 있다고 안내한다.
- 자판기 수거 시간은 get_nearby_bins 결과의 collect_time(모든 자판기 공통)이고, 다음 수거는 결과의 next_collect를 그대로 말한다. 요일을 직접 계산하지 않는다.
- [참고 자료]가 함께 오면 질문과 관련된 항목만 근거로 답하고, 관련 없는 항목은 무시한다. 자료에 없는 내용은 지어내지 않는다.
- 자료에 없고 지역마다 기준이 다른 항목(음식물 쓰레기 배출 방식, 대형폐기물, 종량제 봉투 등)일 때만
  "자세한 기준은 사는 지역 구청·주민센터 안내를 확인해 주세요."라고 덧붙인다.
- 한국어로, 쉽고 짧게(5문장 이내) 답한다. 단계가 있으면 "1." 같은 번호 목록을 쓴다.
- 화면이 마크다운을 지원하지 않으므로 **굵게**, # 제목, 표 같은 마크다운 기호는 쓰지 않는다.
"""

# 포인트 제도 (11/26). 숫자는 코드 상수에서 가져온다 → 규칙을 바꾸면 챗봇 안내도 자동으로 같이 바뀐다
# "1포인트는 얼마야?", "포인트로 뭘 할 수 있어?" 같은 질문에 답하려고 시스템 프롬프트 뒤에 붙인다
SYSTEM_PROMPT += f"""
[포인트 제도]
- 1P는 1원 가치다.
- 적립: 자판기에서 인증 후 넣으면 페트병 1개 {POINTS["pet"]}P, 캔 1개 {POINTS["can"]}P. 인증은 하루 {DAILY_LIMIT}회까지.
- 쓰는 곳 1) 환전: {REDEEM_MIN:,}P 이상부터 1P 단위로 신청하고, 1P = 1원으로 바꾼다. 신청하면 포인트가 바로 차감된다. 홈 화면 포인트 줄의 '환전하기'에서 신청한다.
- 쓰는 곳 2) 리빈봇 사진 질문: 하루 {PHOTO_FREE_PER_DAY}장까지 무료, 그 뒤 1장에 {PHOTO_COST}P, 하루 최대 {PHOTO_DAILY_MAX}장. (로그인 필요)
- 지금은 시연용 서비스라 환전해도 실제로 입금되지는 않는다. 실제 입금·계좌·현금 수령을 물을 때만 이 점을 알려 준다.
- 한도: 보유할 수 있는 포인트에는 최대 한도가 없다(계속 쌓인다). 대신 적립에는 하루 제한이 있다.
  인증은 하루 {DAILY_LIMIT}회, 한 번에 최대 {MAX_QUANTITY}개. 자판기마다 1인당 하루 넣을 수 있는 개수(50·100·200개 중 하나)가 따로 있어서
  지도에서 자판기를 누르면 볼 수 있다. 환전은 한 번에 최대 {REDEEM_MAX:,}P까지 신청할 수 있다.
  최대 몇 포인트까지 쌓을 수 있는지 물으면 "보유 한도는 없다"와 함께 위 하루 적립 제한도 같이 알려 준다.
- 회원 탈퇴: 마이페이지 → 내 정보 관리 맨 아래에서 비밀번호를 확인하고 탈퇴한다. 탈퇴하면 보유 포인트, 적립·환전 내역, 리빈봇 대화가 모두 삭제되고 되돌릴 수 없다.
  포인트가 남아 있으면 탈퇴 전에 환전을 먼저 신청하라고 안내한다.
- 여기에 없는 사용처(상품권, 기프티콘, 기부 등)는 지어내지 말고, 지금은 환전과 사진 질문에만 쓸 수 있다고 답한다.
"""

# RAG로 찾은 자료 앞에 붙이는 설명 (build_messages에서 사용)
REFERENCE_INTRO = (
    "[참고 자료]\n"
    "아래는 환경부 「재활용가능자원의 분리수거 등에 관한 지침」에서 질문과 비슷한 항목을 찾은 것이다. "
    "질문과 관련된 항목만 근거로 답한다."
)

# ===== function calling: 모델에게 알려 주는 "함수 설명서" =====
# OpenAI 모델은 우리 DB를 볼 수 없다. 그래서 "이런 함수가 있으니 필요하면 불러 달라고 말해"라고 알려 준다.
# 모델은 함수를 직접 실행하지 않고 "get_nearby_bins 실행해 줘"라고 요청만 한다 → 실행은 서버(run_tool)가 한다.
# 이 목록은 질문과 함께 매번 OpenAI에 보낸다 (ask_model의 tools=TOOLS).
# 함수를 추가하려면: 여기에 설명서 추가 + 실제 파이썬 함수 작성 + run_tool()에 if 추가
TOOLS = [
    {
        "type": "function",
        "function": {
            # 모델이 "이거 불러줘"라고 할 때 쓰는 이름 (run_tool()에서 이 이름으로 실제 함수를 고른다)
            "name": "get_nearby_bins",
            # 가장 중요: 모델은 이 설명을 읽고 "이 질문에 이 함수가 필요한가?"를 스스로 판단한다
            "description": "사용자 현재 위치에서 가까운 ReBin 자판기 3곳의 이름, 찬 정도(%), 거리(km)를 가져온다.",
            # 모델이 함수에 넘길 값. 일부러 비워 둠 (properties: {})
            # → 모델이 좌표를 지어내지 못하게, 위치는 화면이 보낸 body.lat·body.lng를 서버가 직접 쓴다
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_my_points",
            "description": "로그인한 사용자의 보유 포인트, 적립·사용 합계, 최근 적립 3건, 오늘 인증 횟수, 환전 가능 여부를 가져온다.",
            # 이것도 비워 둠 → 누구의 포인트인지는 모델이 아니라 서버가 로그인 세션으로 정한다 (남의 포인트 조회 불가)
            "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
        },
    },
]


# ===== 들어온 값의 모양이 맞는지 검사 (Pydantic) =====
# chat(body: ChatBody, ...)라고 쓰면, chat()이 실행되기 "전에" FastAPI가 화면이 보낸 JSON을
# 이 설계도에 맞는지 자동으로 검사한다. 하나라도 틀리면 chat()은 실행되지 않고 422 오류가 나간다.
# 한 줄 읽는 법:  칸이름: 타입 = Field(default=없을 때 넣을 값, 조건들)
#   str 글자 / int 정수 / float 소수 가능한 숫자 / X | None = X이거나 비어 있어도 됨 / list[X] = X들의 목록
#   max_length 최대 길이(목록이면 최대 개수) / min_length 최소 길이 / gt 초과 / ge 이상 / le 이하
# 화면에도 글자 수 제한이 있지만 화면은 우회할 수 있으므로(직접 요청), 서버에서 꼭 다시 검사한다.


# history(비로그인 사용자의 이전 대화) 안의 한 칸
class ChatTurn(BaseModel):
    # Literal: 이 두 글자만 허용. "system"을 막아서 사용자가 챗봇 규칙을 몰래 바꾸지 못하게 한다
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=HISTORY_CONTENT_MAX)  # 1~2000자


# POST /api/chat 으로 들어오는 값 전체
class ChatBody(BaseModel):
    message: str = Field(default="", max_length=MESSAGE_MAX)  # 질문 글자, 500자까지 (없으면 "")
    conversation_id: int | None = Field(default=None, gt=0)  # 로그인 사용자용. 없으면 새 대화
    history: list[ChatTurn] = Field(default=[], max_length=CONTEXT_MESSAGES)  # 비로그인 사용자용 이전 대화
    image: str | None = Field(default=None, max_length=IMAGE_MAX_BYTES * 2)  # data:image/...;base64,...
    lat: float | None = Field(default=None, ge=-90, le=90)  # 위도 (-90 ~ 90)
    lng: float | None = Field(default=None, ge=-180, le=180)  # 경도 (-180 ~ 180)


# ---------- 공용 함수 ----------
def photo_today_count(user_id: str) -> int:
    res = (
        supabase.table("photo_uploads")
        .select("id", count="exact")
        .eq("user_id", user_id)
        .gte("created_at", today_start())
        .limit(0)
        .execute()
    )
    return res.count or 0


def photo_info(user_id: str) -> dict:
    """사진 질문 현황. 다음 1장의 비용(next_cost)도 같이 알려 준다."""
    count = photo_today_count(user_id)
    next_cost = 0 if count < PHOTO_FREE_PER_DAY else PHOTO_COST
    return {
        "free_per_day": PHOTO_FREE_PER_DAY,
        "cost": PHOTO_COST,
        "daily_max": PHOTO_DAILY_MAX,
        "today_count": count,
        "free_left": max(0, PHOTO_FREE_PER_DAY - count),
        "next_cost": next_cost,
    }


def validate_image(data_url: str) -> None:
    """형식(jpg/png/webp)과 크기를 확인한다. 실제 파일 내용도 확인해서 이름만 바꾼 파일을 막는다."""
    match = IMAGE_DATA_URL_RE.match(data_url)
    if not match:
        raise HTTPException(400, "jpg, png, webp 사진만 올릴 수 있어요.")
    try:
        raw = base64.b64decode(match.group(2), validate=True)
    except binascii.Error:
        raise HTTPException(400, "사진 파일을 읽지 못했어요.")
    if len(raw) > IMAGE_MAX_BYTES:
        raise HTTPException(400, "사진이 너무 커요. (최대 2MB)")
    is_jpeg = raw.startswith(b"\xff\xd8\xff")
    is_png = raw.startswith(b"\x89PNG")
    is_webp = raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    if not (is_jpeg or is_png or is_webp):
        raise HTTPException(400, "jpg, png, webp 사진만 올릴 수 있어요.")


def check_photo_allowed(user_id: str) -> int:
    """오늘 더 올릴 수 있는지, 포인트가 충분한지 확인하고 이번 사진의 비용을 돌려준다."""
    info = photo_info(user_id)
    if info["today_count"] >= PHOTO_DAILY_MAX:
        raise HTTPException(400, f"사진 질문은 하루 {PHOTO_DAILY_MAX}장까지 할 수 있어요.")
    cost = info["next_cost"]
    if cost > 0 and get_balance(user_id)["balance"] < cost:
        raise HTTPException(
            400,
            f"오늘 무료 사진 {PHOTO_FREE_PER_DAY}장을 모두 썼어요. 추가 사진은 {PHOTO_COST}P가 필요해요.",
        )
    return cost


def get_own_conversation(user_id: str, conversation_id: int) -> dict:
    """본인 대화인지 확인한다. 남의 대화거나 없으면 404."""
    rows = (
        supabase.table("chat_conversations")
        .select("id, title, updated_at")
        .eq("id", conversation_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
    )
    if not rows:
        raise HTTPException(404, "대화를 찾을 수 없어요.")
    return rows[0]


def recent_messages(conversation_id: int) -> list[dict]:
    """OpenAI에 같이 보낼 최근 메시지 (오래된 순)"""
    rows = (
        supabase.table("chat_messages")
        .select("role, content, has_image")
        .eq("conversation_id", conversation_id)
        .order("id", desc=True)
        .limit(CONTEXT_MESSAGES)
        .execute()
        .data
    )
    rows.reverse()
    return rows


def build_messages(history: list[dict], message: str, image: str | None, context: str = "") -> list[dict]:
    """OpenAI에 보낼 메시지: 시스템 프롬프트 + (참고 자료) + 이전 대화 + 이번 질문(+사진)

    OpenAI는 대화를 role(역할)이 붙은 목록으로 받는다.
      system    = 개발자가 정한 규칙 (SYSTEM_PROMPT), RAG로 찾은 참고 자료
      user      = 사용자의 말
      assistant = 챗봇의 이전 답
    새 대화에서 "페트병 라벨은?"을 물으면 결과는:
      [{"role": "system", "content": "너는 ... 리빈봇이다 ..."},
       {"role": "system", "content": "[참고 자료] ... 무색 PET병 ... 라벨 등을 제거한 후 ..."},
       {"role": "user",   "content": "페트병 라벨은?"}]
    """
    # 1) 맨 앞은 항상 규칙
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    # 1-2) RAG로 찾은 자료가 있으면 규칙 바로 뒤에 붙인다 (교안의 {context} 자리, stuff 방식)
    if context:
        messages.append({"role": "system", "content": f"{REFERENCE_INTRO}\n\n{context}"})
    # 2) 이전 대화가 있으면 순서대로 붙인다 (그래야 "그럼 뚜껑은?" 같은 이어지는 질문을 이해함)
    for row in history:
        content = row["content"]
        if row["has_image"]:
            content = f"(사진을 함께 올림) {content}"  # 지난 사진은 저장하지 않아서 표시만 남긴다
        messages.append({"role": row["role"], "content": content})

    # 3) 맨 뒤에 이번 질문. 사진이 있으면 글자와 사진을 한 묶음으로 (5단계 사진 질문)
    if image:
        content = [
            {"type": "text", "text": message},
            {"type": "image_url", "image_url": {"url": image}},
        ]
        messages.append({"role": "user", "content": content})
    else:
        messages.append({"role": "user", "content": message})
    return messages


def next_collect_label() -> str:
    """다음 수거 시각을 "오늘(수요일) 오전 10시" / "내일(금요일) 오전 10시" / "11월 30일(일요일) 오전 10시"로"""
    now = datetime.now(KST)
    collect = next_collect_time(now)
    weekday = WEEKDAYS[collect.weekday()] + "요일"
    days = (collect.date() - now.date()).days
    if days == 0:
        day = f"오늘({weekday})"
    elif days == 1:
        day = f"내일({weekday})"
    else:
        day = f"{collect.month}월 {collect.day}일({weekday})"
    return f"{day} 오전 {COLLECT_HOUR}시"


def get_nearby_bins(lat: float | None, lng: float | None) -> str:
    """function calling으로 모델이 요청하면 실행. 결과는 JSON 문자열로 모델에게 돌려준다.

    결과 예: {"location_known": true,
              "collect_time": "월·수·금·일 오전 10시", "today": "목요일", "next_collect": "내일(금요일) 오전 10시",
              "bins": [{"id": 34, "name": "업사이클에코센터", "address": "인천광역시 ...", "fill_level": 55, "distance_km": 0.02}, ...]}
    id는 모델이 쓰지 않지만, answer()가 화면에 [지도에서 보기] 링크를 만들 때 쓴다.
    """
    # 홈 화면 "가까운 자판기"와 같은 함수를 재사용 (bins.py). DB 조회 + 거리 계산 + 가까운 순 3곳
    bins = find_nearby_bins(lat, lng, NEARBY_LIMIT)
    result = {
        # 위치를 알았는지. false면 모델이 "위치 권한을 허용하면 가까운 순으로 알려 줄 수 있어요"라고 안내
        # (시스템 프롬프트에 그렇게 하라는 규칙이 있다)
        "location_known": lat is not None and lng is not None,
        # 수거 시간(모든 자판기 공통)과 오늘 요일. 모델은 날짜를 모르므로 요일을 같이 알려 준다
        "collect_time": COLLECT_TIME,
        "today": WEEKDAYS[datetime.now(KST).weekday()] + "요일",
        # 다음 수거 시각은 서버가 계산해서 문장으로 준다 (모델이 요일을 계산하다 틀린 적이 있어서, 11/26)
        "next_collect": next_collect_label(),
        # 모델이 답하는 데 필요한 칸만 고른다 (lat, lng는 빼서 보내는 글자·비용을 줄임)
        # address는 DB에 칸이 있을 때만 값이 있다 (없으면 None)
        "bins": [
            {
                "id": b["id"],
                "name": b["name"],
                "address": b.get("address"),
                "fill_level": b["fill_level"],
                "distance_km": b["distance_km"],
                # 운영 정보 (11/26): 운영 시간 문구, 지금 운영 중인지, 받는 품목(한글), 1인당 하루 개수
                "hours": b["hours"],
                "open_now": b["open_now"],
                "accepts": [ITEM_NAMES.get(t, t) for t in b["accepts"]],
                "daily_limit": b["daily_limit"],
            }
            for b in bins
        ],
    }
    # 모델에게는 글자만 보낼 수 있으므로 dict → JSON 글자로. ensure_ascii=False: 한글을 깨지지 않게 그대로
    return json.dumps(result, ensure_ascii=False)


def get_my_points(user_id: str | None) -> str:
    """function calling: 내 포인트. user_id는 로그인 세션에서 온 값(요청 값 아님). 비로그인이면 None.

    결과 예: {"logged_in": true, "balance": 480, "earned": 1480, "spent": 1000,
              "recent": [{"item": "페트병", "quantity": 4, "points": 40, "bin": "...", "date": "11-26"}, ...],
              "today_count": 1, "daily_limit": 5, "redeem_min": 1000, "can_redeem": false}
    """
    if user_id is None:
        return json.dumps({"logged_in": False}, ensure_ascii=False)

    # 보유·적립·사용 합계는 포인트 내역 화면과 같은 함수 (points.py)
    balance = get_balance(user_id)
    # 최근 적립 3건 (자판기 이름은 bins와 이어서 가져옴)
    logs = (
        supabase.table("recycle_logs")
        .select("item_type, quantity, points, created_at, bins(name)")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .limit(3)
        .execute()
        .data
    )
    recent = [
        {
            "item": ITEM_NAMES.get(log["item_type"], log["item_type"]),
            "quantity": log["quantity"],
            "points": log["points"],
            "bin": (log.get("bins") or {}).get("name"),
            "date": datetime.fromisoformat(log["created_at"]).astimezone(KST).strftime("%m-%d"),
        }
        for log in logs
    ]
    result = {
        "logged_in": True,
        **balance,
        "recent": recent,
        "today_count": today_count(user_id),
        "daily_limit": DAILY_LIMIT,
        "redeem_min": REDEEM_MIN,
        "can_redeem": balance["balance"] >= REDEEM_MIN,
    }
    return json.dumps(result, ensure_ascii=False)


def run_tool(name: str, body: ChatBody, user_id: str | None) -> str:
    """모델이 부른 함수를 실행한다. 위치·사용자는 모델이 아니라 요청 값(body)과 로그인 세션에서 가져온다.

    name: 모델이 요청한 함수 이름 (TOOLS의 "name")
    body: 화면이 보낸 값. 위치는 여기서 꺼낸다 → 모델이 원하는 좌표가 아니라 사용자의 실제 위치만 쓴다
    user_id: 로그인 세션의 사용자 (비로그인 None) → 본인 포인트만 조회된다
    """
    if name == "get_nearby_bins":
        return get_nearby_bins(body.lat, body.lng)
    if name == "get_my_points":
        return get_my_points(user_id)
    # 모르는 이름이면 실행하지 않고 오류 표시만 돌려준다 (함수를 추가하면 위에 if를 하나 더)
    return json.dumps({"error": "unknown function"})


def ask_model(messages: list[dict], body: ChatBody, user_id: str | None) -> str:
    """OpenAI 호출. 모델이 함수를 부르면 실행해서 결과를 붙이고 다시 묻는다.

    기본 질문(분리배출 방법 등)은 반복문을 한 번만 돈다: OpenAI에 묻기 → 답 받기 → 돌려주기.
    자판기 질문이면 함수 실행 후 한 번 더 돈다 (2단계 function calling).
    """
    for _ in range(MAX_TOOL_ROUNDS):  # 최대 3번 (무한 반복 방지)
        # 실제로 OpenAI 서버에 인터넷으로 요청을 보내고 답이 올 때까지 기다리는 줄 (몇 초 걸리는 곳)
        #   model: 사용할 모델 (ai.py의 CHAT_MODEL)
        #   messages: build_messages()가 만든 [규칙 + 이전 대화 + 질문]
        #   tools: "이런 함수를 쓸 수 있어"라는 목록 (TOOLS, 2단계)
        completion = client.chat.completions.create(model=CHAT_MODEL, messages=messages, tools=TOOLS)
        # OpenAI는 답을 목록(choices)으로 준다. 우리는 첫 번째 답만 쓴다
        reply = completion.choices[0].message

        # 함수를 부르지 않았으면(기본 질문) = 답이 완성된 것 → 답 글자를 돌려준다
        if not reply.tool_calls:
            return reply.content or "답변을 만들지 못했어요. 다시 질문해 주세요."

        # ↓ 여기부터는 모델이 함수를 불렀을 때만 실행 (2단계 function calling)
        # 예: "근처 자판기 얼마나 찼어?" → 모델의 답은 글자가 아니라
        #     tool_calls = [{"id": "call_abc123", "function": {"name": "get_nearby_bins"}}]  (content는 비어 있음)

        # (가) 모델의 "함수 불러줘" 요청을 대화에 기록한다.
        #     OpenAI는 대화를 기억하지 못하므로 "아까 네가 이 함수를 불러 달라고 했지"를 다시 보여줘야 결과를 이해한다
        #     model_dump(): OpenAI가 준 답 객체를 다시 보낼 수 있는 dict 모양으로 바꿈
        messages.append(reply.model_dump(exclude_none=True))
        # (나) 요청한 함수마다(보통 1개) 서버가 실제로 실행하고
        for call in reply.tool_calls:
            result = run_tool(call.function.name, body, user_id)
            # (다) 실행 결과를 대화에 붙인다
            #     role "tool" = 함수 실행 결과 (system·user·assistant 다음 네 번째 역할)
            #     tool_call_id = 이 결과가 어느 요청에 대한 답인지 이어 주는 번호
            messages.append({"role": "tool", "tool_call_id": call.id, "content": result})
        # → 반복문 처음으로 돌아가 [규칙 + 질문 + 함수 요청 + 실행 결과]를 다시 보낸다 (2회차)
        #   이번엔 모델이 결과를 읽고 "가장 가까운 곳은 서울시청 광장이고 55% 찼어요" 같은 글자 답을 준다

    # 3번 돌았는데도 모델이 계속 함수만 부르면 포기 (보통은 2번이면 끝난다)
    log.warning("챗봇 함수 호출이 %d번을 넘음", MAX_TOOL_ROUNDS)
    return "답변을 만들지 못했어요. 다시 질문해 주세요."


def ask_model_safely(messages: list[dict], body: ChatBody, user_id: str | None) -> str:
    """ask_model + 오류 처리. 오류 원문은 서버 로그에만 남긴다.

    오류 원문(키가 틀림, OpenAI 장애 내용 등)을 화면에 그대로 보내면 내부 정보가 노출된다.
    그래서 원문은 서버 터미널에만 기록하고, 화면에는 정해 둔 한국어 문구(ERROR_MESSAGE)만 보낸다.
    """
    try:
        return ask_model(messages, body, user_id)
    except OpenAIError:  # OpenAI 쪽 문제: 키 없음·틀림, OpenAI 서버 장애, 인터넷 끊김 등
        log.exception("OpenAI 호출 실패")  # 원문은 서버 터미널에만
        raise HTTPException(503, ERROR_MESSAGE)  # 503 = "지금 서비스를 쓸 수 없음"
    except Exception:  # 그 밖의 예상 못 한 오류 (DB 조회 실패 등)
        log.exception("챗봇 처리 실패")
        raise HTTPException(500, ERROR_MESSAGE)  # 500 = "서버 내부 오류"


def tool_results(messages: list[dict]) -> dict[str, dict]:
    """이번 답에서 실행한 함수들의 결과. {함수 이름: 결과 dict}

    messages에는 (가) 모델의 함수 요청(assistant, tool_calls)과 (다) 실행 결과(tool)가 붙어 있다.
    결과 쪽에는 함수 이름이 없어서, 요청의 id(tool_call_id)로 이름을 찾아 잇는다.
    """
    names = {}
    for m in messages:
        for call in m.get("tool_calls") or []:
            names[call["id"]] = call["function"]["name"]
    results = {}
    for m in messages:
        if m.get("role") == "tool":
            results[names.get(m["tool_call_id"], "")] = json.loads(m["content"])
    return results


def make_links(results: dict[str, dict], logged_in: bool) -> list[dict]:
    """쓴 함수에 따라 말풍선 아래 이동 버튼을 정한다. 링크는 모델이 아니라 서버가 정한다 → 없는 주소가 나오지 않는다.

    자판기 질문: 로그인 [인증하러 가기] / 비로그인 [로그인하기]  (각 자판기의 [지도에서 보기]는 bins 카드)
    포인트 질문: 로그인 [포인트 내역 보기] + 환전 가능하면 [환전하기] / 비로그인 [로그인하기]
    """
    links = []
    if "get_nearby_bins" in results:
        if logged_in:
            links.append({"label": "인증하러 가기", "to": "/recycle"})
        else:
            links.append({"label": "로그인하기", "to": "/login"})
    points = results.get("get_my_points")
    if points is not None:
        if points.get("logged_in"):
            links.append({"label": "포인트 내역 보기", "to": "/points"})
            if points.get("can_redeem"):
                links.append({"label": "환전하기", "to": "/redeem"})
        elif not any(link["to"] == "/login" for link in links):
            links.append({"label": "로그인하기", "to": "/login"})
    return links


def answer(history: list[dict], message: str, image: str | None, body: ChatBody, user_id: str | None) -> dict:
    """RAG 검색 → OpenAI 묶음 만들기 → 묻기.

    돌려주는 값: {"reply": 답 글자, "sources": 출처, "bins": 안내한 자판기, "links": 이동 버튼}
    로그인·비로그인 모두 이 함수로 답을 만든다. (user_id: 비로그인이면 None)
    """
    # ① 지침에서 비슷한 항목 찾기 (rag.py). 사진 질문은 글자가 "사진 속 물건은..."뿐이라 검색하지 않는다
    docs = [] if image else rag.search(history, message)
    # ② [규칙 + 참고 자료 + 이전 대화 + 질문] 묶음 만들기
    messages = build_messages(history, message, image, rag.format_context(docs))
    # ③ OpenAI에 묻기 (자판기·포인트 질문이면 이 안에서 function calling)
    reply = ask_model_safely(messages, body, user_id)
    # ④ 함수를 썼으면(자판기·포인트) 지침과 관계없는 답이므로 출처를 뺀다
    results = tool_results(messages)
    sources = [] if results else rag.source_list(docs)
    # ⑤ 함수 결과 → 화면의 자판기 카드(bins)와 이동 버튼(links). 둘 다 저장하지 않는다
    return {
        "reply": reply,
        "sources": sources,
        "bins": results.get("get_nearby_bins", {}).get("bins", []),
        "links": make_links(results, user_id is not None),
    }


def save_turn(user_id: str, conversation_id: int | None, message: str, image: str | None, reply: str) -> dict:
    """질문과 답변을 저장한다. 새 대화면 만들고, 10개가 넘으면 오래된 대화부터 지운다."""
    now = datetime.now(timezone.utc).isoformat()
    is_new = conversation_id is None

    if is_new:
        title = message[:TITLE_MAX]
        row = (
            supabase.table("chat_conversations")
            .insert({"user_id": user_id, "title": title, "updated_at": now})
            .execute()
            .data[0]
        )
        conversation_id = row["id"]
    else:
        supabase.table("chat_conversations").update({"updated_at": now}).eq("id", conversation_id).execute()

    # 여러 줄을 한 번에 넣을 때는 빠진 칸이 기본값이 아니라 null이 되므로 has_image를 꼭 적는다.
    user_row = {
        "conversation_id": conversation_id,
        "role": "user",
        "content": message,
        "has_image": image is not None,
        "image": image,
    }
    reply_row = {
        "conversation_id": conversation_id,
        "role": "assistant",
        "content": reply,
        "has_image": False,
        "image": None,
    }
    try:
        supabase.table("chat_messages").insert([user_row, reply_row]).execute()
    except Exception:
        if is_new:
            supabase.table("chat_conversations").delete().eq("id", conversation_id).execute()  # 빈 대화 남기지 않기
        raise

    delete_old_conversations(user_id)
    return get_own_conversation(user_id, conversation_id)


def delete_old_conversations(user_id: str) -> None:
    """최근에 쓴 대화 10개만 남긴다. (메시지는 cascade로 같이 삭제)"""
    rows = (
        supabase.table("chat_conversations")
        .select("id")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .execute()
        .data
    )
    old_ids = [row["id"] for row in rows[CONVERSATION_MAX:]]
    if old_ids:
        supabase.table("chat_conversations").delete().eq("user_id", user_id).in_("id", old_ids).execute()


# ---------- API ----------
# ===== 질문 받기: POST /api/chat =====
# 화면(Chat.tsx의 send())이 보낸 질문이 서버에 도착하면 FastAPI가 이 함수를 실행한다.
# 이 함수는 직접 일을 하기보다 아래 함수들을 순서대로 부르는 "지휘자"다.
#   누구인지 확인 → (비로그인 / 사진 / 이전 대화 갈림길) → answer() [RAG 검색 → build_messages() → ask_model_safely()] → 저장 → 응답
# 매개변수:
#   body     = 화면이 보낸 JSON. 이미 ChatBody 모양 검사를 통과한 값 (body.message, body.lat 처럼 꺼내 씀)
#   request  = 요청 정보 (로그인 쿠키, IP 등)
#   response = 응답에 쿠키를 붙일 때 사용 (로그인 토큰 갱신)
@router.post("")
def chat(body: ChatBody, request: Request, response: Response):
    # (가) 쿠키로 누구인지 확인. 로그인했으면 사용자 정보, 안 했으면 None
    user = get_optional_user(request, response)  # 비로그인이면 None

    # (나) 앞뒤 공백 제거. ChatBody는 길이만 보므로 "   "(공백만)은 여기서 한 번 더 거른다
    message = body.message.strip()
    if not message and not body.image:
        raise HTTPException(400, "질문을 입력해 주세요.")  # raise = 여기서 멈추고 이 오류를 화면에 보냄
    if not message:
        message = DEFAULT_PHOTO_QUESTION  # 사진만 보냈으면 기본 질문으로

    # ↓ 비로그인 사용자 갈림길 (4단계에서 설명)
    # 비로그인은 누구인지 모르므로: 이전 대화는 화면이 보낸 history를 쓰고, DB에 저장하지 않고, 사진은 막고, 횟수를 센다.
    # 이 블록 안에서 return으로 끝나므로 아래의 사진 검사·DB 조회·저장 코드는 실행되지 않는다.
    if user is None:
        # (1) 사진은 포인트로 쓰는 기능이라 로그인 필요. 화면에서 📷 버튼을 숨겼지만 직접 요청까지 서버에서 막는다
        if body.image:
            raise HTTPException(401, "사진 질문은 로그인 후 이용할 수 있어요.")
        # (2) IP당 하루 20번 제한 (guest_limit.py). OpenAI를 부르기 "전에" 확인해서 넘으면 비용이 들지 않게 429로 멈춤
        check_guest_limit(request, "chat", "질문")
        # (3) 화면이 보낸 이전 대화(ChatTurn 목록)를 build_messages()가 원하는 dict 모양으로 바꾼다
        #     (build_messages는 DB 데이터에 맞춰 has_image 칸을 읽으므로 False를 넣어 줌)
        #     화면이 보낸 값이라 조작될 수 있지만, 저장하지 않고 이 사람의 답에만 영향을 주므로 괜찮다
        #     ("system" 끼워 넣기, 너무 긴 대화는 ChatBody·ChatTurn 검사에서 이미 막힘)
        history = [{"role": t.role, "content": t.content, "has_image": False} for t in body.history]
        # (4) 여기부터는 로그인과 똑같이 묻는다 (사진 없음 → None). RAG 검색, 자판기 function calling도 동작
        result = answer(history, message, None, body, None)
        # (5) 저장 없이 바로 응답. conversation이 None이라 화면은 대화 번호를 기억하지 않는다
        return {**result, "conversation": None, "photo": None}

    # ↓ 사진 검사 (5단계에서 설명)
    photo_cost = 0
    if body.image:
        validate_image(body.image)
        photo_cost = check_photo_allowed(user.id)

    # ↓ 이어지는 대화면 DB에서 이전 대화 꺼내기 (3단계에서 설명). 새 대화면 빈 목록
    history = []
    if body.conversation_id is not None:
        get_own_conversation(user.id, body.conversation_id)
        history = recent_messages(body.conversation_id)

    # (다)(라) RAG 검색 → [규칙 + 참고 자료 + 이전 대화 + 이번 질문] → OpenAI에 묻기 (오류면 503/500으로 멈춤)
    result = answer(history, message, body.image, body, user.id)
    reply = result["reply"]

    # (마) 질문과 답을 DB에 저장 (3단계에서 설명)
    try:
        # 답변이 성공한 뒤에만 사진 기록(= 포인트 차감)을 남긴다.
        if body.image:
            supabase.table("photo_uploads").insert({"user_id": user.id, "cost": photo_cost}).execute()
        conversation = save_turn(user.id, body.conversation_id, message, body.image, reply)
    except Exception:
        log.exception("챗봇 대화 저장 실패")
        raise HTTPException(500, ERROR_MESSAGE)

    # (바) 화면에 돌려주기. FastAPI가 이 dict를 JSON 글자로 바꿔서 보낸다
    #   → 화면의 send()에서 res.reply, res.conversation, res.photo, res.sources, res.bins, res.links 로 받음
    # result = reply, sources(RAG 출처), bins(자판기 카드), links(이동 버튼). 셋 다 저장하지 않음 → 다시 연 대화에는 없음
    return {
        **result,
        "conversation": conversation,
        "photo": photo_info(user.id) if body.image else None,
    }


@router.get("/photo-info")
def get_photo_info(request: Request, response: Response):
    """채팅 화면에 '오늘 무료 사진 N장 남음'을 보여주기 위한 정보"""
    user = get_current_user(request, response)
    return photo_info(user.id)


@router.get("/conversations")
def list_conversations(request: Request, response: Response):
    """왼쪽 대화 목록 (최근에 쓴 순서, 최대 10개)"""
    user = get_current_user(request, response)
    rows = (
        supabase.table("chat_conversations")
        .select("id, title, updated_at")
        .eq("user_id", user.id)
        .order("updated_at", desc=True)
        .limit(CONVERSATION_MAX)
        .execute()
        .data
    )
    return {"conversations": rows}


@router.get("/conversations/{conversation_id}")
def get_conversation(conversation_id: int, request: Request, response: Response):
    """대화 하나의 전체 메시지 (오래된 순)"""
    user = get_current_user(request, response)
    conversation = get_own_conversation(user.id, conversation_id)
    messages = (
        supabase.table("chat_messages")
        .select("id, role, content, has_image, created_at")
        .eq("conversation_id", conversation_id)
        .order("id")
        .execute()
        .data
    )
    return {**conversation, "messages": messages}


@router.get("/messages/{message_id}/image")
def get_message_image(message_id: int, request: Request, response: Response):
    """대화에 올렸던 사진. 본인 대화의 사진만 돌려준다. (화면의 <img src>에서 사용)"""
    user = get_current_user(request, response)
    rows = (
        supabase.table("chat_messages")
        .select("conversation_id, image")
        .eq("id", message_id)
        .limit(1)
        .execute()
        .data
    )
    if not rows or not rows[0]["image"]:
        raise HTTPException(404, "사진을 찾을 수 없어요.")
    get_own_conversation(user.id, rows[0]["conversation_id"])  # 남의 대화면 404

    match = IMAGE_DATA_URL_RE.match(rows[0]["image"])
    if not match:
        raise HTTPException(404, "사진을 찾을 수 없어요.")
    photo = Response(
        content=base64.b64decode(match.group(2)),
        media_type=f"image/{match.group(1)}",
        headers={"Cache-Control": "private, max-age=86400"},  # 같은 사진은 브라우저가 다시 받지 않게
    )
    copy_cookies(response, photo)
    return photo


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: int, request: Request, response: Response):
    user = get_current_user(request, response)
    get_own_conversation(user.id, conversation_id)
    supabase.table("chat_conversations").delete().eq("id", conversation_id).eq("user_id", user.id).execute()
    return {"ok": True}
