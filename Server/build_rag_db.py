"""RAG용 벡터 DB(Chroma) 만들기. 교안 Practice I~IV 순서 그대로.

사용법 (프로젝트 최상위 폴더에서):
    Server\\venv\\Scripts\\python Server\\build_rag_db.py          # DB 새로 만들기 + 검색 테스트
    Server\\venv\\Scripts\\python Server\\build_rag_db.py --test   # 만들지 않고 기존 DB로 검색 테스트만

흐름:
    Step 1·2  rag_data/ 폴더의 .txt를 읽어 ===== 기준으로 chunk 나누기 (세부품목 하나 = chunk 하나)
    Step 3    chunk마다 임베딩(벡터) 만들어 Chroma DB(Server/chroma_DB/)에 저장
    Step 4    retriever로 테스트 질문과 비슷한 chunk 3개 찾아 출력

- 자료(.txt)를 고치거나 추가하면 이 파일을 다시 실행한다. (기존 DB를 지우고 새로 만든다)
- 임베딩 모델을 바꾸면 반드시 다시 만든다. (DB를 만들 때와 검색할 때 모델이 같아야 함)
- 폴더 이름이 지역 꼬리표(region)가 된다. national = 전국 공통(환경부), incheon = 인천
"""

import shutil
import sys
from pathlib import Path

from dotenv import load_dotenv
from langchain_chroma import Chroma
from langchain_core.documents import Document
from langchain_openai import OpenAIEmbeddings

SERVER_DIR = Path(__file__).resolve().parent
DATA_DIR = SERVER_DIR / "rag_data"  # 자료 폴더 (national/, incheon/ ...)
DB_DIR = SERVER_DIR / "chroma_DB"  # 벡터 DB가 저장되는 폴더 (교안의 persist_directory)
COLLECTION = "rebin_guide"  # DB 안의 묶음 이름
EMBEDDING_MODEL = "text-embedding-3-large"  # 교안과 같은 모델 (한국어에 유리)
CHUNK_SEPARATOR = "====="

# chunk 윗부분의 "이름: 값" 줄 중 metadata로 옮길 것들
META_KEYS = {"출처": "source", "구분": "section", "쪽": "page", "품목": "item", "세부품목": "detail"}

TEST_QUESTIONS = [
    "페트병 라벨은 떼고 버려야 해?",
    "영수증도 종이로 버려도 돼?",
    "다 쓴 부탄가스는 어떻게 버려?",
]

# 루트 .env에서 OPENAI_API_KEY를 읽는다 (OpenAIEmbeddings가 알아서 찾아 씀)
load_dotenv(SERVER_DIR.parent / ".env")


def parse_chunk(text: str, region: str, file_name: str) -> Document:
    """chunk 글 하나를 Document로 바꾼다. 윗부분 "출처: ..." 같은 줄은 metadata로도 넣는다."""
    metadata = {"region": region, "file": file_name}
    for line in text.splitlines():
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        key = key.strip()
        if key in META_KEYS:
            metadata[META_KEYS[key]] = value.strip()
    # page_content(검색·답변에 쓰는 글)는 chunk 전체. 품목 이름이 들어 있어야 검색이 잘 된다
    return Document(page_content=text, metadata=metadata)


def load_chunks() -> list[Document]:
    """Step 1·2: rag_data/<지역>/*.txt 를 읽어 chunk 목록을 만든다."""
    chunks = []
    for path in sorted(DATA_DIR.glob("*/*.txt")):
        region = path.parent.name
        text = path.read_text(encoding="utf-8")
        for part in text.split(CHUNK_SEPARATOR):
            part = part.strip()
            if part:
                chunks.append(parse_chunk(part, region, path.name))
        print(f"  {region}/{path.name}")
    return chunks


def build_db(embedding: OpenAIEmbeddings) -> Chroma:
    """Step 3: chunk를 벡터로 바꿔 Chroma DB에 저장한다. 기존 DB는 지우고 새로 만든다."""
    print("[Step 1·2] 자료 읽기 + chunk 나누기")
    chunks = load_chunks()
    print(f"  → chunk {len(chunks)}개")
    print()
    print("[Step 1·2 확인] 첫 번째 chunk")
    print(chunks[0].page_content)
    print(chunks[0].metadata)
    print()

    if DB_DIR.exists():
        shutil.rmtree(DB_DIR)
    print(f"[Step 3] 임베딩 + Chroma DB 저장 ({EMBEDDING_MODEL})")
    vector_db = Chroma.from_documents(
        documents=chunks,
        embedding=embedding,
        persist_directory=str(DB_DIR),
        collection_name=COLLECTION,
    )
    print(f"  → {DB_DIR} 에 저장 완료")
    print()
    return vector_db


def load_db(embedding: OpenAIEmbeddings) -> Chroma:
    """이미 만든 DB를 불러온다 (교안의 "Loading existing Chroma DB")."""
    if not DB_DIR.exists():
        print("DB가 없습니다. --test 없이 먼저 실행해서 만드세요.")
        sys.exit(1)
    return Chroma(
        persist_directory=str(DB_DIR),
        embedding_function=embedding,
        collection_name=COLLECTION,
    )


def test_search(vector_db: Chroma) -> None:
    """Step 4: retriever로 비슷한 chunk 3개를 찾아 본다."""
    # 교안의 as_retriever(k=3)는 k가 적용되지 않아 기본값 4개가 나온다 → search_kwargs로 넣어야 함
    retriever = vector_db.as_retriever(search_kwargs={"k": 3})
    print("[Step 4] retriever 검색 테스트")
    for question in TEST_QUESTIONS:
        print("=" * 60)
        print(f"질문: {question}")
        docs = retriever.invoke(question)
        for i, doc in enumerate(docs, start=1):
            meta = doc.metadata
            print(f"  {i}. [{meta.get('region')}] {meta.get('item')} / {meta.get('detail')} (쪽 {meta.get('page')})")


def main() -> None:
    embedding = OpenAIEmbeddings(model=EMBEDDING_MODEL)
    if "--test" in sys.argv:
        vector_db = load_db(embedding)
    else:
        vector_db = build_db(embedding)
    test_search(vector_db)


if __name__ == "__main__":
    main()
