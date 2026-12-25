---
title: Chainlit
date: 2024-08-13
tags:
- AI
- ui
- langchain
- chatbot
- development
draft: false
enableToc: true
description: "Chainlit으로 업로드한 문서에 답하는 챗봇을 만들고, Step으로 검색과 생성 과정을 화면에 표시하는 방법을 정리한다."
summary: "Chainlit은 파이썬 함수에 데코레이터를 붙여 채팅 화면을 만드는 오픈소스 패키지다. PDF나 텍스트 파일을 올리면 색인한 뒤 질문에 답하고 출처를 보여주는 챗봇을 LangChain과 함께 구현한다. 처리 과정을 보여주는 Step의 사용법과 2026년 12월 기준으로 달라진 부분도 정리한다."
published: 2024-08-13
modified: 2026-12-26
---
Chainlit은 파이썬 코드만으로 대화형 AI 화면을 만드는 오픈소스 패키지다. `@cl.on_chat_start`, `@cl.on_message`를 붙인 함수를 작성하면 채팅 화면, 파일 업로드, 스트리밍을 프론트엔드 코드 없이 쓸 수 있다. 이 글은 LangChain과 함께 업로드한 문서에 답하는 RAG 챗봇을 만들고, 처리 과정을 `Step`으로 보여주는 방법을 정리한다.

> [!note] 2026년 12월 기준
> 본문 코드는 2024년 8월에 쓴 것이다. 이후 Chainlit은 원 개발팀이 2025년 5월에 손을 떼고 [커뮤니티가 유지보수](https://github.com/Chainlit/chainlit)한다. 사라진 API와 LangChain의 바뀐 경로는 글 끝에 모았다.

## 문서 질의응답 챗봇의 흐름

```mermaid
flowchart TB
    A["채팅 시작: 파일 업로드"] --> B["문서 분할"]
    B --> C["임베딩 후 Chroma에 저장"]
    C --> D["검색 체인을 세션에 저장"]
    D --> E["메시지마다 검색하고 답변"]
    E --> F["답변과 출처 표시"]
```

파일 처리와 체인 생성은 채팅을 시작할 때 한 번만 하고, 이후 메시지는 `cl.user_session`에 저장한 체인을 꺼내 쓴다. 사용자마다 세션이 나뉘므로 대화 기록과 문서도 섞이지 않는다.

### 설치와 초기화

```bash
pip install chainlit langchain langchain-community openai tiktoken chromadb pypdf
```

```python
import chainlit as cl
from chainlit.types import AskFileResponse
from langchain.document_loaders import PyPDFLoader, TextLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain.embeddings import OpenAIEmbeddings
from langchain.vectorstores import Chroma
from langchain.memory import ConversationBufferMemory, ChatMessageHistory
from langchain.chains import ConversationalRetrievalChain
from langchain.chat_models import ChatOpenAI

# 텍스트 분할 설정
text_splitter = RecursiveCharacterTextSplitter(
    chunk_size=1000,
    chunk_overlap=100
)

# OpenAI 임베딩 초기화
embeddings = OpenAIEmbeddings()

# 컬렉션 추적을 위한 세트
collections = set()

# 환영 메시지
welcome_message = "안녕하세요! 문서에 대해 질문하려면 PDF 또는 텍스트 파일을 업로드해주세요."
```

### 파일을 벡터 스토어에 저장

`process_file`은 업로드한 PDF나 텍스트 파일을 읽어 나눈다.

```python
def process_file(file: AskFileResponse):
    if file.type == "text/plain":
        Loader = TextLoader
    elif file.type == "application/pdf":
        Loader = PyPDFLoader

    loader = Loader(file.path)
    documents = loader.load()
    docs = text_splitter.split_documents(documents)
    return docs
```

`get_docsearch`는 나눈 문서를 Chroma에 저장한다. 이미 저장한 파일이면 기존 컬렉션을 쓴다.

```python
def get_docsearch(file: AskFileResponse):
    docs = process_file(file)
    cl.user_session.set("docs", docs)
    collection_name = file.id

    if collection_name in collections:
        docsearch = Chroma(
            collection_name=collection_name, embedding_function=embeddings
        )
    else:
        docsearch = Chroma.from_documents(
            docs, embeddings, collection_name=collection_name
        )
        collections.add(collection_name)

    return docsearch
```

### 채팅 시작

`get_docsearch`는 동기 함수라 그대로 부르면 임베딩이 끝날 때까지 다른 사용자의 요청도 멈춘다. `cl.make_async`로 감싸 별도 스레드에서 실행한다.

```python
@cl.on_chat_start
async def start():
    files = None
    while files is None:
        files = await cl.AskFileMessage(
            content=welcome_message,
            accept=["text/plain", "application/pdf"],
            max_size_mb=20,
            timeout=180,
        ).send()

    file = files[0]

    msg = cl.Message(content=f"Processing `{file.name}`...")
    await msg.send()

    docsearch = await cl.make_async(get_docsearch)(file)

    message_history = ChatMessageHistory()

    memory = ConversationBufferMemory(
        memory_key="chat_history",
        output_key="answer",
        chat_memory=message_history,
        return_messages=True,
    )
    chain = ConversationalRetrievalChain.from_llm(
        ChatOpenAI(model_name="gpt-4o-mini", temperature=0, streaming=True),
        chain_type="stuff",
        retriever=docsearch.as_retriever(),
        memory=memory,
        return_source_documents=True,
    )

    msg.content = f"`{file.name}` 처리가 완료되었습니다. 이제 질문하실 수 있습니다!"
    await msg.update()

    cl.user_session.set("chain", chain)
```

`ConversationalRetrievalChain`이 이전 대화와 새 질문을 합쳐 검색하는 방식은 [[LLM Chain Chatbot + RAG]]에서 설명했다.

### 메시지 처리와 출처 표시

```python
@cl.on_message
async def main(message: cl.Message):
    chain = cl.user_session.get("chain")  # type: ConversationalRetrievalChain
    cb = cl.AsyncLangchainCallbackHandler()

    async with cl.Step(name="ConversationalRetrievalChain", type="retriever") as step:
        step.input = message.content
        res = await chain.ainvoke(message.content, callbacks=[cb])
        for source in res["source_documents"]:
            await step.stream_token(str(source))

    answer = res["answer"]
    source_documents = res["source_documents"]  # type: List[Document]

    text_elements = []  # type: List[cl.Text]

    if source_documents:
        for source_idx, source_doc in enumerate(source_documents):
            source_name = f"source_{source_idx}"
            text_elements.append(
                cl.Text(
                    content=source_doc.page_content, name=source_name, display="side"
                )
            )
        source_names = [text_el.name for text_el in text_elements]

        if source_names:
            answer += f"\nSources: {', '.join(source_names)}"
        else:
            answer += "\nNo sources found"

    await cl.Message(content=answer, elements=text_elements).send()
```

`display="side"`로 만든 `cl.Text`는 메시지 본문에 그 이름이 있어야 [링크로 바뀐다](https://docs.chainlit.io/concepts/element). 답변 끝에 `source_0` 같은 이름을 붙이는 이유다. 이름을 누르면 검색된 원문이 옆에 열린다.

코드를 `app.py`로 저장하고 `chainlit run app.py -w`로 실행한다. `-w`를 붙이면 코드를 고칠 때마다 다시 불러온다.

## Step으로 처리 과정 표시

`cl.Step`은 검색이나 LLM 호출 같은 중간 단계를 채팅 화면에 보여주는 컨텍스트 관리자다. 블록에 들어갈 때 단계가 생기고, 나올 때 결과가 화면에 반영된다. 자주 쓰는 매개변수는 다음과 같다.

- `name`: 단계의 이름
- `type`: 단계의 유형(`retrieval`, `llm`, `tool` 등)
- `elements`: 단계에 첨부할 요소의 리스트
- `language`: 출력의 언어. 코드 강조에 쓴다

입력과 출력을 지정하는 기본 형태다.

```python
@cl.on_message
async def main():
    async with cl.Step(name="Test") as step:
        step.input = "hello"
        step.output = "world"
```

LLM의 응답은 `stream_token`으로 받는 대로 표시한다. `client`는 OpenAI의 `AsyncOpenAI()` 인스턴스다.

```python
@cl.on_message
async def main(msg: cl.Message):
    async with cl.Step(name="gpt4", type="llm") as step:
        step.input = msg.content

        stream = await client.chat.completions.create(
            messages=[{"role": "user", "content": msg.content}],
            stream=True,
            model="gpt-4",
            temperature=0,
        )

        async for part in stream:
            delta = part.choices[0].delta
            if delta.content:
                await step.stream_token(delta.content)
```

`with` 블록을 중첩하면 안쪽 단계가 바깥 단계의 하위 단계가 된다.

```python
@cl.on_chat_start
async def main():
    async with cl.Step(name="Parent step") as parent_step:
        parent_step.input = "Parent step input"

        async with cl.Step(name="Child step") as child_step:
            child_step.input = "Child step input"
            child_step.output = "Child step output"

        parent_step.output = "Parent step output"
```

## 화면 요소

메시지에 붙이는 요소와 설정 화면의 입력 위젯은 따로 있다.

- 메시지 요소: `Text`, `Image`, `Pdf`, `File`, `Dataframe`(pandas 데이터프레임), `TaskList`(작업 목록)
- 설정 입력 위젯(`chainlit.input_widget`): `Select`(드롭다운), `Slider`, `Switch`, `TextInput`
- 파일 받기: `AskFileMessage`

## 2026년 12월 기준으로 바뀐 점

- 예전 예제에 나오는 `cl.Step`의 `root`와 `cl.Avatar`는 [1.1.300](https://docs.chainlit.io/guides/migration/1.1.300)에서 사라졌다. 최상위에 보일 응답은 `cl.Message`로 보내고, 아바타 이미지는 `/public/avatars`에 둔다.
- `Step`은 기본으로 접힌 상태로 표시된다. 처음부터 펼치려면 2.3.0에서 추가된 [`default_open=True`](https://docs.chainlit.io/api-reference/step-class)를 쓴다.
- LangChain 1.x에서는 `langchain.chains`와 `langchain.memory`를 [`langchain-classic`](https://docs.langchain.com/oss/python/migrate/langchain-v1)에서 가져온다. 벡터 스토어와 모델은 `langchain-chroma`, `langchain-openai`에 있다.

Chainlit에 붙일 Agent는 [[Agent 사용 RAG+Tavily]]에서, LangChain의 기본 구성은 [[LangChain]]에서 다룬다.
