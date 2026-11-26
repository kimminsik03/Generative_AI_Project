"""회원가입 / 로그인 / 내 정보 / 로그아웃 API.

- Supabase Auth는 서버에서만 사용한다. (client는 /api/auth/* 만 호출)
- 로그인 토큰은 httpOnly 쿠키로 내려줘서 브라우저 JS에서 읽을 수 없게 한다.
- 이메일·비밀번호는 Supabase Auth, 이름·전화번호는 profiles 테이블에 저장한다.
- 오류 응답에는 Supabase/DB 오류 원문을 넣지 않는다. (원문은 서버 로그에만 남김)
"""

import logging
import re

from fastapi import APIRouter, HTTPException, Request, Response
from postgrest.exceptions import APIError
from pydantic import BaseModel
from supabase_auth.errors import AuthApiError, AuthError

from db import new_client, supabase

router = APIRouter(prefix="/api/auth", tags=["auth"])
log = logging.getLogger("uvicorn.error")

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
# 세션 유지 시간(11/26): 마지막 요청 후 1시간 동안 아무것도 안 하면 로그아웃.
# 로그인한 상태로 요청할 때마다 refresh 쿠키의 1시간을 다시 채운다(get_current_user) → 쓰는 동안에는 끊기지 않음
SESSION_MAX_AGE = 60 * 60
COOKIE_OPTIONS = {"httponly": True, "samesite": "lax", "secure": False, "path": "/"}  # 배포(https) 시 secure=True

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^010[0-9]{8}$")  # profiles.phone 의 DB 제약과 같게
EMAIL_MAX = 254
NAME_MAX = 20
PASSWORD_MIN = 6
PASSWORD_MAX = 30  # 11/26: 72 → 30 (화면 입력칸도 30자에서 더 안 쳐짐)

UNIQUE_VIOLATION = "23505"  # PostgreSQL: unique 제약 위반


# ---------- 요청 모델 ----------
class RegisterBody(BaseModel):
    email: str
    password: str
    name: str
    phone: str


class LoginBody(BaseModel):
    email: str
    password: str


class ProfileBody(BaseModel):
    name: str
    phone: str


class PasswordBody(BaseModel):
    current_password: str
    new_password: str


class DeleteBody(BaseModel):
    password: str  # 탈퇴 전 본인 확인용 현재 비밀번호


# ---------- 공용 함수 ----------
def normalize_phone(phone: str) -> str:
    """'010-1234-5678', '010 1234 5678' → '01012345678'"""
    return re.sub(r"[\s-]", "", phone)


def validate_name(name: str) -> str:
    name = name.strip()
    if not name or len(name) > NAME_MAX:
        raise HTTPException(400, f"이름은 1~{NAME_MAX}자로 입력해 주세요.")
    return name


def validate_phone(phone: str) -> str:
    phone = normalize_phone(phone)
    if not PHONE_RE.match(phone):
        raise HTTPException(400, "전화번호는 010으로 시작하는 11자리 숫자로 입력해 주세요.")
    return phone


def validate_password(password: str) -> None:
    if not PASSWORD_MIN <= len(password) <= PASSWORD_MAX:
        raise HTTPException(400, f"비밀번호는 {PASSWORD_MIN}~{PASSWORD_MAX}자로 입력해 주세요.")


def phone_taken(phone: str, except_user_id: str | None = None) -> bool:
    """다른 회원이 이미 쓰는 전화번호인지"""
    query = supabase.table("profiles").select("user_id").eq("phone", phone)
    if except_user_id:
        query = query.neq("user_id", except_user_id)
    return bool(query.limit(1).execute().data)


def get_profile(user_id: str) -> dict:
    res = supabase.table("profiles").select("name, phone").eq("user_id", user_id).limit(1).execute()
    if res.data:
        return res.data[0]
    return {"name": "", "phone": ""}


def user_to_dict(user) -> dict:
    profile = get_profile(user.id)
    return {
        "id": user.id,
        "email": user.email,
        "name": profile["name"],
        "phone": profile["phone"],
    }


def set_session_cookies(response: Response, session) -> None:
    access_age = min(session.expires_in, SESSION_MAX_AGE)
    response.set_cookie(ACCESS_COOKIE, session.access_token, max_age=access_age, **COOKIE_OPTIONS)
    response.set_cookie(REFRESH_COOKIE, session.refresh_token, max_age=SESSION_MAX_AGE, **COOKIE_OPTIONS)


def clear_session_cookies(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE, path="/")
    response.delete_cookie(REFRESH_COOKIE, path="/")


def sign_in(email: str, password: str):
    # 화면 입력칸이 30자로 막아도 직접 요청은 길게 보낼 수 있다 → Supabase에 보내기 전에 서버에서 거절.
    # 틀린 비밀번호와 같은 문구로 답한다 (길이 규칙을 따로 알려 주지 않음)
    if len(email) > EMAIL_MAX or len(password) > PASSWORD_MAX:
        raise HTTPException(401, "이메일 또는 비밀번호가 올바르지 않습니다.")
    try:
        return new_client().auth.sign_in_with_password({"email": email, "password": password})
    except AuthApiError:
        raise HTTPException(401, "이메일 또는 비밀번호가 올바르지 않습니다.")


def get_current_user(request: Request, response: Response):
    """쿠키로 로그인한 사용자를 찾는다. 다른 API에서도 user_id는 반드시 이 함수로 가져온다.

    access 토큰이 만료됐으면 refresh 토큰으로 갱신하고 새 쿠키를 내려준다.
    access 토큰이 유효하면 refresh 쿠키의 유지 시간(1시간)만 다시 채운다.
    로그인하지 않았으면 401.
    """
    access = request.cookies.get(ACCESS_COOKIE)
    refresh = request.cookies.get(REFRESH_COOKIE)

    if access:
        try:
            res = supabase.auth.get_user(access)
            if res and res.user:
                if refresh:
                    response.set_cookie(REFRESH_COOKIE, refresh, max_age=SESSION_MAX_AGE, **COOKIE_OPTIONS)
                return res.user
        except AuthError:
            pass  # 만료 등 → refresh 시도

    if refresh:
        try:
            res = new_client().auth.refresh_session(refresh)
            if res.session and res.user:
                set_session_cookies(response, res.session)
                return res.user
        except AuthError:
            pass

    clear_session_cookies(response)
    raise HTTPException(401, "로그인이 필요합니다.")


def copy_cookies(source: Response, target: Response) -> None:
    """Response를 직접 만들어 돌려줄 때(사진, mp3) get_current_user가 갱신한 로그인 쿠키를 옮겨 준다."""
    for key, value in source.headers.items():
        if key.lower() == "set-cookie":
            target.headers.append("set-cookie", value)


def get_optional_user(request: Request, response: Response):
    """로그인했으면 사용자, 안 했으면 None. (비로그인도 쓸 수 있는 API용. 예: 챗봇)

    get_current_user()와의 차이:
      get_current_user()  → 로그인 안 했으면 401 오류로 멈춘다 (포인트·인증 등 로그인 필수 API)
      get_optional_user() → 로그인 안 했으면 None을 주고 계속 진행 (챗봇 질문·음성)
    """
    # 쿠키가 아예 없으면 확인할 것도 없이 비로그인
    if not request.cookies.get(ACCESS_COOKIE) and not request.cookies.get(REFRESH_COOKIE):
        return None
    # 쿠키가 있으면 get_current_user()로 진짜 확인한다 (같은 확인 코드를 두 번 쓰지 않으려고 빌려 씀)
    # 확인에 실패하면(토큰 만료 등) get_current_user가 401을 던지는데, 그걸 잡아서 None으로 바꾼다
    try:
        return get_current_user(request, response)
    except HTTPException:
        return None


# ---------- API ----------
@router.post("/register")
def register(body: RegisterBody, response: Response):
    email = body.email.strip().lower()
    if len(email) > EMAIL_MAX or not EMAIL_RE.match(email):
        raise HTTPException(400, "이메일 형식이 올바르지 않습니다.")
    validate_password(body.password)
    name = validate_name(body.name)
    phone = validate_phone(body.phone)

    # 전화번호 중복은 Auth 계정을 만들기 전에 먼저 확인
    if phone_taken(phone):
        raise HTTPException(400, "이미 가입된 전화번호입니다.")

    # 1) Auth 계정 생성 (이메일·비밀번호)
    try:
        created = supabase.auth.admin.create_user(
            {
                "email": email,
                "password": body.password,
                "email_confirm": True,  # 이메일 인증 없이 바로 사용
            }
        )
    except AuthApiError as e:
        if getattr(e, "code", "") == "email_exists" or "already" in str(e).lower():
            raise HTTPException(400, "이미 가입된 이메일입니다.")
        log.warning("회원가입 실패(Auth): %s", e)
        raise HTTPException(400, "회원가입에 실패했습니다. 잠시 후 다시 시도해 주세요.")

    user_id = created.user.id

    # 2) profiles 저장. 실패하면 방금 만든 Auth 계정을 지워서 반쪽짜리 회원이 남지 않게 한다.
    try:
        supabase.table("profiles").insert({"user_id": user_id, "name": name, "phone": phone}).execute()
    except APIError as e:
        supabase.auth.admin.delete_user(user_id)
        if e.code == UNIQUE_VIOLATION:
            raise HTTPException(400, "이미 가입된 전화번호입니다.")
        log.warning("회원가입 실패(profiles): %s", e)
        raise HTTPException(400, "회원가입에 실패했습니다. 잠시 후 다시 시도해 주세요.")

    # 3) 가입 후 바로 로그인 처리
    res = sign_in(email, body.password)
    set_session_cookies(response, res.session)
    return {"user": user_to_dict(res.user)}


@router.post("/login")
def login(body: LoginBody, response: Response):
    res = sign_in(body.email.strip().lower(), body.password)
    set_session_cookies(response, res.session)
    return {"user": user_to_dict(res.user)}


@router.get("/me")
def me(request: Request, response: Response):
    user = get_current_user(request, response)
    return {"user": user_to_dict(user)}


@router.patch("/me")
def update_me(body: ProfileBody, request: Request, response: Response):
    """내 정보 수정 (이름, 전화번호). 이메일은 바꾸지 않는다."""
    user = get_current_user(request, response)
    name = validate_name(body.name)
    phone = validate_phone(body.phone)

    if phone_taken(phone, except_user_id=user.id):
        raise HTTPException(400, "이미 다른 회원이 사용 중인 전화번호입니다.")

    try:
        supabase.table("profiles").update({"name": name, "phone": phone}).eq("user_id", user.id).execute()
    except APIError as e:
        if e.code == UNIQUE_VIOLATION:
            raise HTTPException(400, "이미 다른 회원이 사용 중인 전화번호입니다.")
        log.warning("내 정보 수정 실패: %s", e)
        raise HTTPException(400, "내 정보를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.")

    return {"user": user_to_dict(user)}


@router.post("/password")
def change_password(body: PasswordBody, request: Request, response: Response):
    """비밀번호 변경. 현재 비밀번호를 확인한 뒤 바꾸고, 새 비밀번호로 다시 로그인 처리한다."""
    user = get_current_user(request, response)
    validate_password(body.new_password)
    if body.current_password == body.new_password:
        raise HTTPException(400, "새 비밀번호가 현재 비밀번호와 같습니다.")
    # 현재 비밀번호도 30자가 넘으면 맞을 수 없으므로 Supabase에 보내지 않고 거절 (sign_in과 같은 이유)
    if len(body.current_password) > PASSWORD_MAX:
        raise HTTPException(400, "현재 비밀번호가 올바르지 않습니다.")

    try:
        new_client().auth.sign_in_with_password({"email": user.email, "password": body.current_password})
    except AuthApiError:
        raise HTTPException(400, "현재 비밀번호가 올바르지 않습니다.")

    try:
        supabase.auth.admin.update_user_by_id(user.id, {"password": body.new_password})
    except AuthApiError as e:
        log.warning("비밀번호 변경 실패: %s", e)
        raise HTTPException(400, "비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.")

    # 새 비밀번호로 세션 다시 발급 (쿠키 교체)
    res = sign_in(user.email, body.new_password)
    set_session_cookies(response, res.session)
    return {"ok": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    access = request.cookies.get(ACCESS_COOKIE)
    if access:
        try:
            supabase.auth.admin.sign_out(access)  # 서버 쪽 refresh 토큰도 무효화
        except AuthError:
            pass
    clear_session_cookies(response)
    return {"ok": True}


@router.delete("/me")
def delete_me(body: DeleteBody, request: Request, response: Response):
    """회원 탈퇴 (11/26). 현재 비밀번호로 본인을 한 번 더 확인한 뒤 Auth 계정을 지운다.

    profiles·recycle_logs·redemptions·chat_conversations(+chat_messages)·photo_uploads는
    모두 auth.users를 on delete cascade로 참조하므로, 계정 하나만 지우면 포인트·기록·대화가 같이 지워진다. (되돌릴 수 없음)
    """
    user = get_current_user(request, response)
    # 30자가 넘으면 맞을 수 없으므로 Supabase에 보내지 않고 거절 (sign_in과 같은 이유)
    if len(body.password) > PASSWORD_MAX:
        raise HTTPException(400, "비밀번호가 올바르지 않습니다.")
    try:
        new_client().auth.sign_in_with_password({"email": user.email, "password": body.password})
    except AuthApiError:
        raise HTTPException(400, "비밀번호가 올바르지 않습니다.")

    try:
        supabase.auth.admin.delete_user(user.id)
    except Exception:
        log.exception("회원 탈퇴 실패")
        raise HTTPException(500, "탈퇴를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.")

    clear_session_cookies(response)
    return {"ok": True}
