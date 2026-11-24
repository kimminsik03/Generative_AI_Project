"""RAG 검색 (교안 Practice V의 RAG_Retriever.py에 해당).

흐름: 서버가 켜질 때 한 번 → Chroma DB 불러오기 → retriever, 질문 다듬기 체인 준비
      질문이 올 때마다 chat.py가 search() 호출
        → ① 이전 대화가 있으면 질문 다듬기 ("그건 어떻게 버려?" → "페트병 뚜껑은 어떻게 버리나요?")
        → ② 원래 질문 + 다듬은 질문으로 retriever 검색 → 비슷한 chunk 최대 3개 (유사도 0.1 미만은 버림)
        → ③ format_context()로 찾은 chunk를 글 하나로 합쳐 프롬프트에 넣는다 (chat.py의 build_messages)
        → ④ source_list()로 화면에 보여줄 출처 목록을 만든다 (chat.py 응답의 sources)
- DB는 build_rag_db.py로 미리 만들어 둔다. (경로·임베딩 모델은 그 파일의 값을 그대로 씀)
- OPENAI_API_KEY나 DB 폴더가 없으면(팀원 컴퓨터) 경고만 남기고 RAG 없이 동작한다. search()가 빈 목록을 돌려줌
- 검색이 실패해도 챗봇은 멈추지 않는다. (오류는 서버 로그에만 남기고 빈 목록)
"""

import logging
import warnings

from langchain_chroma import Chroma
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_openai import ChatOpenAI, OpenAIEmbeddings

from ai import CHAT_MODEL, api_key
from build_rag_db import COLLECTION, DB_DIR, EMBEDDING_MODEL

log = logging.getLogger("uvicorn.error")

TOP_K = 3  # 찾아올 chunk 최대 개수
# 유사도 기준. 이보다 낮은 chunk는 관계없는 것으로 보고 버린다 (11/24 측정)
#   관련 있는 질문의 1위: 0.10~0.29 ("페트병 라벨" 0.18, "깨진 유리" 0.29)
#   관계없는 질문: 0 아래 ("안녕" -0.19, "오늘 날씨" -0.17, "포인트는 어떻게 모아?" -0.11)
MIN_RELEVANCE = 0.1
REWRITE_HISTORY = 4  # 질문 다듬기에 쓰는 최근 메시지 개수 (질문·답 2번 정도면 대명사를 풀기에 충분)

# 유사도가 0 아래로 나오면 LangChain이 경고를 찍는다. 위 기준으로 걸러내므로 경고는 끈다
warnings.filterwarnings("ignore", message="Relevance scores must be between 0 and 1")
warnings.filterwarnings("ignore", message="No relevant docs were retrieved")

# 교안 38쪽 query_augmentation_prompt 와 같은 역할
REWRITE_PROMPT = ChatPromptTemplate.from_messages(
    [
        MessagesPlaceholder(variable_name="messages"),  # 최근 대화
        (
            "system",
            "기존 대화 내용에 기반하여 사용자의 아래 질문의 의도를 파악해 명료한 한 문장의 질문으로 변환하라. "
            "대명사나 이, 저, 그와 같은 표현을 명확한 명사로 표현하라. 변환한 질문만 출력하라.\n\n{query}",
        ),
    ]
)


def load_retriever():
    """서버가 켜질 때 한 번: DB 불러오기 + retriever + 질문 다듬기 체인. 준비가 안 되면 (None, None)."""
    if not api_key:
        log.warning("OPENAI_API_KEY가 없어 RAG 검색 없이 동작합니다.")
        return None, None
    if not DB_DIR.exists():
        log.warning("RAG DB가 없어 검색 없이 동작합니다. (Server\\build_rag_db.py 실행 필요)")
        return None, None

    # DB를 만들 때와 같은 임베딩 모델이어야 질문 벡터와 chunk 벡터를 비교할 수 있다
    embedding = OpenAIEmbeddings(model=EMBEDDING_MODEL, api_key=api_key)
    vector_db = Chroma(
        persist_directory=str(DB_DIR),
        embedding_function=embedding,
        collection_name=COLLECTION,
    )
    # 교안의 as_retriever(k=3)는 k가 적용되지 않음 → search_kwargs로 넣는다
    # similarity_score_threshold: 3개를 무조건 가져오지 않고, 유사도가 기준 이상인 것만 (최대 3개)
    retriever = vector_db.as_retriever(
        search_type="similarity_score_threshold",
        search_kwargs={"k": TOP_K, "score_threshold": MIN_RELEVANCE},
    )

    # 교안 38쪽 query_augmentation_chain: 프롬프트 → 모델 → 글자만 꺼내기
    llm = ChatOpenAI(model=CHAT_MODEL, api_key=api_key)
    rewrite_chain = REWRITE_PROMPT | llm | StrOutputParser()
    log.info("RAG DB 불러오기 완료")
    return retriever, rewrite_chain


retriever, rewrite_chain = load_retriever()


def rewrite_query(history: list[dict], message: str) -> str:
    """① 이전 대화를 보고 질문을 명확하게 다듬는다. 새 대화(이전 대화 없음)면 그대로 돌려준다.

    history: chat.py의 이전 대화 [{"role": "user"|"assistant", "content": ...}, ...]
    """
    if not history:
        return message  # 풀어야 할 "그거"가 없으니 모델을 부르지 않는다 (시간·비용 절약)
    # LangChain 메시지 모양으로 바꾼다: ("human", 글) / ("ai", 글)
    recent = [
        ("human" if row["role"] == "user" else "ai", row["content"])
        for row in history[-REWRITE_HISTORY:]
    ]
    return rewrite_chain.invoke({"messages": recent, "query": message}).strip()


def search(history: list[dict], message: str) -> list[Document]:
    """질문과 관련된 chunk를 찾는다. 준비가 안 됐거나 실패하면 빈 목록."""
    if retriever is None:
        return []
    try:
        rewritten = rewrite_query(history, message)
        # ② 교안 44쪽처럼 원래 질문 + 다듬은 질문을 합쳐 검색 (한쪽이 놓친 단어를 다른 쪽이 보완)
        query = message if rewritten == message else f"{message}\n{rewritten}"
        docs = retriever.invoke(query)
        log.info("RAG 검색: %r → %s", rewritten, [d.metadata.get("detail") for d in docs])
        return docs
    except Exception:
        log.exception("RAG 검색 실패")
        return []


def format_context(docs: list[Document]) -> str:
    """③ 찾은 chunk를 프롬프트에 넣을 글 하나로 합친다. (교안 stuff 방식의 {context} 자리)"""
    return "\n\n---\n\n".join(doc.page_content for doc in docs)


def source_list(docs: list[Document]) -> list[dict]:
    """④ 화면에 보여줄 출처 목록. (교안 46쪽 expander의 "문서: ... / page: ...")"""
    return [
        {
            "source": doc.metadata.get("source", ""),
            "page": doc.metadata.get("page", ""),
            "item": doc.metadata.get("item", ""),
            "detail": doc.metadata.get("detail", ""),
        }
        for doc in docs
    ]
