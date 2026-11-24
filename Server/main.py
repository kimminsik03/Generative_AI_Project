"""서버의 시작점. `npm run dev`(uvicorn main:app)를 하면 이 파일의 app이 켜진다.

요청이 오면 주소를 보고 담당 파일(router)로 보낸다.
각 파일의 router에 prefix(주소 앞부분)가 정해져 있다.
  예) chat.py의 router = APIRouter(prefix="/api/chat")
      + chat() 위의 @router.post("")  →  POST /api/chat 요청이 오면 chat() 실행
"""

from fastapi import FastAPI

from auth import router as auth_router
from bins import router as bins_router
from chat import router as chat_router
from db import supabase
from points import router as points_router
from recycle import router as recycle_router
from redeem import router as redeem_router
from voice import router as voice_router

app = FastAPI()
app.include_router(auth_router)  # /api/auth/...     회원가입·로그인·내 정보
app.include_router(points_router)  # /api/points       보유 포인트·내역
app.include_router(bins_router)  # /api/bins/...     자판기
app.include_router(recycle_router)  # /api/recycle/...  인증·적립
app.include_router(redeem_router)  # /api/redemptions  환전 신청
app.include_router(chat_router)  # /api/chat/...     챗봇 질문·사진·대화 기록
app.include_router(voice_router)  # /api/chat/stt, /api/chat/tts  음성
