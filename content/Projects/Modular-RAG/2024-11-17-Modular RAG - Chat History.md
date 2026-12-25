---
title: Modular RAG - Chat History 설계
date: 2024-11-17
tags:
- modular-rag
- chat-history
- database-design
- chatbot
- architecture
- scalability
draft: false
enableToc: true
description: "챗봇의 대화를 Chat Session, Chat Messages, Chat Summary 테이블로 나눠 저장하고, 오래된 메시지를 요약해 관리하는 설계를 정리한다."
summary: "Modular RAG 챗봇의 대화 기록을 저장하는 테이블 설계다. 세션과 메시지를 나누고, 일정 같은 중요 정보는 세션의 메타데이터에, 긴 대화의 요약은 별도 테이블에 저장한다. SQLAlchemy 모델과 요약 함수, 메타데이터 방식의 한계를 함께 정리한다."
published: 2024-11-17
modified: 2026-12-26
---
챗봇을 설계하다가 채팅 기록을 저장하는 방식을 고민하게 됐다. 대화를 세션(Chat Session)과 메시지(Chat Messages)로 나눠 저장하고, 중요 정보와 요약을 더하는 구조로 정했다. 일반적인 챗봇과 카카오톡 봇에서 함께 쓰는 것을 염두에 둔 설계다.

## 저장 구조

```mermaid
flowchart TB
    U["users"] -->|1:N| S["chat_sessions: 대화 단위와 메타데이터"]
    S -->|1:N| M["chat_messages: 발신자, 내용, 시각"]
    S -->|1:N| Y["chat_summaries: 기간별 요약"]
```

세션은 사용자와 봇의 대화 한 묶음이다. 시작 시간과 참여자, 채팅방 정보를 담는다. 메시지는 하나씩 독립된 행으로 저장하고, 세션 ID를 외래 키로 두어 어느 세션에 속하는지 연결한다.

여기에 다음 기능을 추가하고 싶었다.

- 메타데이터 관리: 일정, 준비물 같은 중요 정보를 세션에 저장한다. 대화 중 일정이 언급되면 자동으로 뽑아 추가한다.
- 요약: 메시지가 많아지면 이전 메시지를 요약해 기록을 짧게 유지한다.
- 기억: 사용자가 기억해 달라고 한 정보를 저장해 뒤에 이어지는 대화에서 쓴다. “내가 22일에 회의가 있다고 했지?” 같은 질문에 답하기 위해서다.

## Chat Session

```python
class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    description = Column(JSON, nullable=True)  # 대화 세션에 대한 간단 정보
    session_metadata = Column("metadata", JSON, nullable=True)  # 일정, 준비물, 중요 정보 등 추가 정보
    start_time = Column(DateTime(timezone=True), server_default=func.now())
```

SQLAlchemy의 선언형 모델에서 `metadata`는 예약된 이름이라 2.0에서 속성 이름으로 쓰면 `InvalidRequestError`가 난다. 속성은 `session_metadata`로 두고 컬럼 이름만 `metadata`로 [지정한다](https://docs.sqlalchemy.org/en/20/orm/declarative_tables.html#naming-declarative-mapped-columns-explicitly).

메타데이터는 Agent가 도구로 읽고 쓰게 할 예정이다. Agent가 이 도구를 잘 쓸지는 테스트해 봐야 한다.

### 메타데이터 저장 예

아래 대화에서 일정과 할 일을 뽑는다.

```
User: 우리 22일에 프로젝트 발표 있어.
Bot: 프로젝트 발표를 일정에 추가할게요. 장소는 어디인가요?
User: 회의실 1이야.
Bot: 알겠습니다. 준비물이나 역할을 추가하시겠어요?
User: 발표 자료는 내가 준비하고, 회의실 예약은 김팀장님이 맡아줘.
```

```
{
  "schedules": [
    {
      "id": "schedule1",
      "title": "프로젝트 발표",
      "date": "2024-11-22",
      "time": "10:00",
      "location": "회의실 1",
      "tasks": [
        {
          "name": "프레젠테이션 자료 준비",
          "type": "preparation",
          "assigned_to": "user1"
        },
        {
          "name": "회의실 예약",
          "type": "role",
          "assigned_to": "김팀장"
        }
      ]
    }
  ]
}
```

예시의 `time` 값은 대화에 나오지 않는다. 실제로 저장할 때는 대화에 없는 값을 비워 두어야 잘못된 일정을 기억하지 않는다.

일정을 추가할 때는 기존 딕셔너리를 수정하지 말고 새 딕셔너리를 대입한다. 일반 `JSON` 컬럼은 안쪽 값만 바꾸면 변경을 감지하지 못해 저장되지 않는다.

```python
data = chat_session.session_metadata or {}
chat_session.session_metadata = {
    **data,
    "schedules": [*data.get("schedules", []), new_schedule],
}
```

일정과 관련 데이터가 많지 않으면 메타데이터로 충분히 관리할 수 있다. 데이터가 매우 많아지거나 일정, 준비물을 중심으로 대량 처리해야 하면 테이블 분리를 고려해야 한다.

## Chat Messages

```python
class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid4()))
    session_id = Column(String(36), ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False)
    sender_type = Column(Enum(MessageSenderType), nullable=False)  # USER 또는 BOT
    sender = Column(Text, nullable=False)  # 발신자 이름 또는 ID
    content = Column(Text, nullable=False)  # 메시지 내용
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
```

## Chat Summary

요약도 메타데이터에 넣을 수 있지만, 일정과 달리 모든 대화에 생기므로 별도 테이블로 만들었다. 요약한 메시지의 시작과 종료 시간을 함께 저장해 어느 구간의 요약인지 알 수 있다.

```python
class ChatSummary(Base):
    __tablename__ = "chat_summaries"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid4()))
    session_id = Column(String(36), ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False)
    start_time = Column(DateTime(timezone=True), nullable=False)  # 요약 시작 시간
    end_time = Column(DateTime(timezone=True), nullable=False)    # 요약 종료 시간
    content = Column(Text, nullable=False)  # 요약 내용
    created_at = Column(DateTime(timezone=True), server_default=func.now())  # 요약 생성 시간
```

### 요약 생성

메시지가 `message_limit`에 이르면 오래된 메시지부터 그만큼 요약하고, 원본은 삭제하거나 요약했다고 표시한다. `db`는 SQLAlchemy 세션이고 `summarize_text`는 LLM으로 요약하는 함수다.

```python
def summarize_chat(session_id, message_limit=100):
    # 세션에 연결된 메시지 가져오기
    messages = db.query(ChatMessage).filter(ChatMessage.session_id == session_id).order_by(ChatMessage.timestamp).all()
    
    if len(messages) >= message_limit:
        # 요약 대상 메시지 선택
        messages_to_summarize = messages[:message_limit]
        
        # 요약 내용 생성
        summary_content = " ".join([msg.content for msg in messages_to_summarize])
        summary_content = summarize_text(summary_content)  # 요약 알고리즘 적용

        # 요약 데이터 저장
        summary = ChatSummary(
            session_id=session_id,
            start_time=messages_to_summarize[0].timestamp,
            end_time=messages_to_summarize[-1].timestamp,
            content=summary_content,
        )
        db.add(summary)
        
        # 기존 메시지 삭제 또는 플래그 업데이트
        for msg in messages_to_summarize:
            db.delete(msg)  # 또는 msg.is_summarized = True
        db.commit()
```

원본을 처리하는 방식에 따라 필요한 작업이 다르다.

- 삭제: 저장량이 줄지만 사용자가 이전 대화를 다시 볼 수 없고, 요약이 틀려도 원본으로 확인할 수 없다.
- 표시: `ChatMessage`에 `is_summarized` 컬럼을 추가하고, 메시지를 조회할 때 표시되지 않은 것만 가져와야 한다. 그러지 않으면 같은 메시지를 다시 요약한다.

개수 대신 경과 시간을 기준으로 요약할 수도 있다. 위 함수는 개수만 확인한다.

## 이어지는 글

저장소를 고르는 기준은 [[2024-11-25-Modular RAG - RDBMS vs NoSQL|RDBMS와 NoSQL 선택]]에서, 대화방 안팎의 기억을 나누는 방법은 [[2024-12-22-Modular RAG - Short Term, Long Term Memory|단기 기억과 장기 기억]]에서 다룬다.
