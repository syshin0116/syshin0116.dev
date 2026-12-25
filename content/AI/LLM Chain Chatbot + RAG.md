---
title: LLM Chain Chatbot + RAG
date: 2024-04-11
tags:
- llm
- langchain
- chatbot
- rag
- nlp
- conversational-ai
draft: false
enableToc: true
description: "이전 대화를 반영해 문서를 검색하는 LangChain의 ConversationalRetrievalChain이 동작하는 순서와 구현 방법, 현재의 대체 API를 정리한다."
summary: "ConversationalRetrievalChain은 대화 기록과 후속 질문을 합쳐 독립된 질문을 만들고, 그 질문으로 문서를 검색한 뒤 답을 생성한다. 기본 구현과 질문 생성 프롬프트를 바꾸는 방법, 이 체인이 맞지 않는 경우, 2026년 12월 기준의 대체 API를 정리한다."
published: 2024-04-11
modified: 2026-12-26
---
문서 챗봇에 "그럼 며칠인가요?"라고 물으면 이 문장만으로는 검색할 내용을 알 수 없다. LangChain의 `ConversationalRetrievalChain`은 이전 대화 기록과 새 질문을 합쳐 독립된 질문을 만든 뒤 문서를 검색하고 답한다. 이 글은 체인의 동작 순서와 구현 방법을 정리한다.

> [!note] 2026년 12월 기준
> 이 체인은 LangChain 1.x의 `langchain` 패키지에서 빠지고 `langchain-classic`으로 옮겨졌다. 본문은 2024년 4월의 LangChain 0.1 코드이며, 대체 방법은 마지막 절에 적었다.

## 동작 순서

```mermaid
flowchart TB
    I["대화 기록 + 후속 질문"] -->|LLM 호출| Q["독립된 질문"]
    Q --> R["벡터 저장소 검색"]
    R -->|LLM 호출| A["답변"]
```

입력은 `chat_history`(이전 대화 기록)와 `question`(새 질문)이다.

1. 질문 생성: LLM이 대화 기록과 후속 질문을 독립된 질문 하나로 바꾼다. 대화 기록이 비어 있으면 이 단계를 건너뛴다.
2. 검색: 독립된 질문으로 검색기(Retriever)에서 문서를 가져온다.
3. 답변 생성: 검색한 문서와 질문을 프롬프트에 넣어 답을 만든다.

첫 질문 이후에는 답변마다 LLM을 두 번 호출하므로 비용과 지연 시간이 늘어난다. 질문을 잘못 바꾸면 검색 결과도 틀리므로, 답이 이상하면 `return_generated_question=True`로 생성된 질문을 먼저 확인한다.

## 기본 구현

### 환경 설정

```bash
pip install "langchain==0.1.16" "langchain-openai==0.1.3" chromadb tiktoken
```

```python
import os
os.environ["OPENAI_API_KEY"] = "your-api-key"
```

### 벡터 저장소와 검색기

`documents`는 문서 로더로 읽고 나눈 `Document` 목록이다.

```python
from langchain.vectorstores import Chroma
from langchain.embeddings import OpenAIEmbeddings

# 문서에서 임베딩 생성
embeddings = OpenAIEmbeddings()
vectorstore = Chroma.from_documents(documents, embeddings)
```

```python
retriever = vectorstore.as_retriever(
    search_type="similarity",
    search_kwargs={"k": 3}
)
```

`k`는 한 번에 가져올 문서 수다.

### 체인 생성과 호출

```python
from langchain.chains import ConversationalRetrievalChain
from langchain.chat_models import ChatOpenAI

llm = ChatOpenAI(temperature=0.7, model="gpt-3.5-turbo")
chain = ConversationalRetrievalChain.from_llm(
    llm=llm,
    retriever=retriever,
    return_source_documents=True,
    verbose=True
)
```

`temperature`를 높이면 표현이 다양해지고 낮추면 응답이 일정해진다. 문서 내용에 따라 답해야 하는 챗봇이라면 낮은 값에서 시작하는 편이 낫다.

체인은 대화 기록을 스스로 저장하지 않는다. 호출할 때마다 질문과 답을 `chat_history`에 넣어 준다.

```python
question = "수습 기간에도 연차가 생기나요?"
result = chain.invoke({"question": question, "chat_history": []})

chat_history = [(question, result["answer"])]
result = chain.invoke({"question": "며칠인가요?", "chat_history": chat_history})

print(result["answer"])
print(result["source_documents"])
```

기록을 자동으로 쌓으려면 `memory`에 `ConversationBufferMemory`를 넘긴다. [[Chainlit]]의 예제가 이 방식을 쓴다.

## 질문 생성 프롬프트 바꾸기

독립된 질문을 만드는 방식을 바꾸려면 구성 요소를 직접 조립한다. 프롬프트의 입력 변수는 `chat_history`와 `question`이어야 한다. 아래 코드의 `...`는 각자 채울 부분이다.

```python
from langchain.chains import (
    StuffDocumentsChain, LLMChain, ConversationalRetrievalChain
)
from langchain_core.prompts import PromptTemplate
from langchain_community.llms import OpenAI

# 문서 결합 체인 설정
combine_docs_chain = StuffDocumentsChain(...)
vectorstore = ...
retriever = vectorstore.as_retriever()

# 독립적인 질문 생성 방법 제어
# 'chat_history'와 'question'을 입력 변수로 사용해야 함
template = (
    "Combine the chat history and follow up question into "
    "a standalone question. Chat History: {chat_history}"
    "Follow up question: {question}"
)
prompt = PromptTemplate.from_template(template)
llm = OpenAI()
question_generator_chain = LLMChain(llm=llm, prompt=prompt)

# 최종 체인 설정
chain = ConversationalRetrievalChain(
    combine_docs_chain=combine_docs_chain,
    retriever=retriever,
    question_generator=question_generator_chain,
)
```

같은 용어를 다르게 부르는 도메인이라면 이 프롬프트에 용어 규칙을 넣어 검색 질문의 표기를 맞출 수 있다.

## 맞는 경우와 다른 방식

고객 지원 문서, 사내 지식, 학습 자료처럼 검색할 곳이 하나로 정해진 문서 챗봇에 맞는다. 이 체인은 인사말에도 매번 검색하고, 검색 결과가 부족해도 다시 찾지 않는다. 검색 여부나 검색할 곳을 모델이 정해야 하면 [[Agent 사용 RAG+Tavily]]의 방식을 쓴다. 응답 속도가 문제라면 [[RAG+Groq]]처럼 생성 모델을 바꾸는 방법이 있다.

## 2026년 12월 기준 대체 방법

기존 코드를 유지하려면 `pip install langchain-classic` 후 가져오는 경로만 바꾼다.

```python
from langchain_classic.chains import ConversationalRetrievalChain
```

체인 구조를 유지하면서 옮길 때는 같은 패키지의 `create_history_aware_retriever`와 `create_retrieval_chain`을 함께 쓴다. 클래스의 지원 중단 안내가 대안으로 지정한 조합이며, 질문 생성과 검색, 답변을 나눠 정의한다. 검색 여부까지 모델에 맡기려면 `create_agent`에 검색을 도구로 붙이고, 대화 기록은 [checkpointer](https://docs.langchain.com/oss/python/langchain/short-term-memory)에 저장한다.

클래스의 매개변수는 [API 문서](https://api.python.langchain.com/en/latest/chains/langchain.chains.conversational_retrieval.base.ConversationalRetrievalChain.html)에 있다. 지금은 새 레퍼런스 첫 화면으로 이동하므로 [`langchain-classic` 레퍼런스](https://reference.langchain.com/python/langchain-classic)에서 찾는다. LangChain의 다른 구성 요소는 [[LangChain]]에 정리했다.
