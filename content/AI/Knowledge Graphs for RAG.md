---
title: Knowledge Graphs for RAG
date: 2024-08-15
tags:
- AI
- deep-learning
- knowledge-graph
- rag
- neo4j
- graph-database
draft: false
enableToc: true
description: "지식 그래프의 노드와 관계를 정리하고, Neo4j에서 Cypher로 조회해 RAG의 검색에 쓰는 방법을 다룬다."
summary: "지식 그래프는 개체를 노드로, 개체 사이의 연결을 관계로 저장한다. DeepLearning.AI의 Knowledge Graphs for RAG 강의를 들으며 노드와 관계의 구조, LangChain의 Neo4jGraph 연결, Cypher의 패턴 매칭을 정리하고, 벡터 검색만으로 찾기 어려운 다단계 관계를 조회하는 예를 붙였다."
published: 2024-08-15
modified: 2026-12-26
---
지식 그래프(Knowledge Graph)는 개체를 노드로, 개체 사이의 연결을 관계로 저장한다. RAG에 쓰면 "이 배우가 나온 영화를 감독한 사람"처럼 여러 관계를 거쳐야 하는 질문의 근거를 조회할 수 있다. 이 글은 DeepLearning.AI의 [Knowledge Graphs for RAG](https://learn.deeplearning.ai/courses/knowledge-graphs-rag/lesson/1/introduction) 강의를 들으며 그래프의 구조와 Neo4j의 쿼리 언어 Cypher를 정리한 것이다. `Person`, `Course`, `Movie` 노드가 나오는 그림은 강의 자료다.

![모나리자, 다빈치, 루브르, 파리 등을 노드로 두고 painted, is located in 같은 관계로 연결한 지식 그래프](https://i.imgur.com/v3dXFGn.png)

## 노드와 관계

노드(node)는 사람이나 강의 같은 개체이고, 관계(relationship)는 두 노드를 잇는 엣지다. 그래프의 패턴은 노드를 소괄호로, 관계를 대괄호로 적는다.

![Person 노드 Andreas에서 Andrew로 이어지는 KNOWS 관계](https://i.imgur.com/aqQtqhM.png)

`(Person)-[KNOWS]->(Person)`

![두 Person이 KNOWS로 이어지고, 한 사람은 TEACHES, 다른 사람은 INTRODUCES로 같은 Course에 연결된 그래프](https://i.imgur.com/Kmhm0zd.png)

`(Person)-[TEACHES]->(Course)<-[INTRODUCES]-(Person)`

관계도 노드처럼 키와 값으로 된 속성을 가질 수 있다. 아래 그림에서는 알게 된 해, 가르친 해, 소개한 섹션이 관계에 저장된다.

![KNOWS에 since, TEACHES에 year, INTRODUCES에 section 속성이 붙은 그래프](https://i.imgur.com/bOdx0b4.png)

- 노드는 라벨을 붙여 묶을 수 있다. `Person`, `Course`가 라벨이다.
- 관계에는 항상 타입과 방향이 있다.
- 노드와 관계 모두 속성을 가질 수 있다.

## 영화 데이터로 Cypher 익히기

### 연결과 데이터 구조

LangChain의 `Neo4jGraph`로 데이터베이스에 연결한다.

```python
from langchain_community.graphs import Neo4jGraph

kg = Neo4jGraph(
    url=NEO4J_URI, username=NEO4J_USERNAME, password=NEO4J_PASSWORD, database=NEO4J_DATABASE
)
```

> [!note] 2026년 12월 기준
> `langchain_community`의 `Neo4jGraph`는 지원이 끝났다. `pip install langchain-neo4j` 후 `from langchain_neo4j import Neo4jGraph`로 [바꿔 가져온다](https://docs.langchain.com/oss/python/integrations/graphs/neo4j_cypher). 데이터는 Neo4j의 [Movies 예제](https://neo4j.com/docs/getting-started/appendix/example-data/)로 준비할 수 있다.

실습 데이터는 인물(`Person`)과 영화(`Movie`)로 이루어진다.

![Person에서 Movie로 이어지는 ACTED_IN 관계](https://i.imgur.com/cutLMPA.png)

인물은 이름과 출생 연도를, 영화는 제목, 홍보 문구, 개봉 연도를 속성으로 가진다.

![Person의 속성 name, born과 Movie의 속성 title, tagline, released](https://i.imgur.com/A0EADne.png)

두 노드 사이에는 출연 외에도 여러 관계가 있다. 한 사람이 같은 영화에 출연하고 감독도 했다면 `ACTED_IN`과 `DIRECTED`를 각각 연결한다.

![Person과 Movie 사이의 ACTED_IN, DIRECTED, WROTE, PRODUCED, REVIEWED 관계와 Person 사이의 FOLLOWS 관계](https://i.imgur.com/nqVR5Jg.png)

### 노드 조회

Cypher는 찾으려는 그래프의 모양을 `MATCH`에 적는다. 모든 노드의 수를 세는 쿼리다.

```python
# 모든 노드의 수
cypher = """
  MATCH (n) 
  RETURN count(n)
  """
```

```python
result = kg.query(cypher)
result
```

결과:
```
[{'count(n)': 171}]
```

`AS`로 별칭을 붙이면 결과를 그 이름으로 꺼낼 수 있다.

```python
cypher = """
  MATCH (n) 
  RETURN count(n) AS numberOfNodes
  """
result = kg.query(cypher)
result
```

결과:
```
[{'numberOfNodes': 171}]
```

결과 활용:
```python
print(f"There are {result[0]['numberOfNodes']} nodes in this graph.")
```

출력:
```
There are 171 nodes in this graph.
```

라벨을 지정하면 영화 노드만 센다.

```python
cypher = """
  MATCH (n:Movie) 
  RETURN count(n) AS numberOfMovies
  """
kg.query(cypher)
```

결과:
```
[{'numberOfMovies': 38}]
```

속성값으로 특정 노드를 찾는다.

```python
cypher = """
  MATCH (tom:Person {name:"Tom Hanks"}) 
  RETURN tom
  """
kg.query(cypher)
```

결과:
```
[{'tom': {'born': 1956, 'name': 'Tom Hanks'}}]
```

### 관계를 따라가는 조회

관계까지 패턴에 넣으면 여러 단계를 한 번에 따라갈 수 있다. 다음은 톰 행크스가 출연한 영화와 그 감독을 찾는 쿼리다.

```python
cypher = """
  MATCH (tom:Person {name:"Tom Hanks"})-[:ACTED_IN]->(m:Movie)<-[:DIRECTED]-(d:Person)
  RETURN m.title AS movie, d.name AS director
  ORDER BY m.released, m.title
  LIMIT 3
  """
kg.query(cypher)
```

결과:
```
[{'movie': 'Joe Versus the Volcano', 'director': 'John Patrick Stanley'},
 {'movie': 'A League of Their Own', 'director': 'Penny Marshall'},
 {'movie': 'Sleepless in Seattle', 'director': 'Nora Ephron'}]
```

## RAG에서 쓰는 방법

벡터 검색은 질문과 비슷한 텍스트를 찾는다. 출연 정보와 감독 정보가 서로 다른 문서에 있으면 두 문서가 모두 검색돼야 답할 수 있다. 지식 그래프에서는 위 쿼리처럼 관계를 따라가 필요한 사실만 LLM에 넘긴다.

대신 개체와 관계를 미리 뽑아 그래프로 만들어야 하고, 원본이 바뀌면 그래프도 갱신해야 한다. 질문이 대부분 한 문서 안에서 해결되면 [[LLM Chain Chatbot + RAG]] 같은 벡터 검색으로 시작하고, 여러 개체의 관계를 묻는 질문이 많을 때 그래프를 더하는 편이 낫다.

LLM으로 문서에서 그래프를 만들고 벡터 검색과 함께 쓰는 구현은 [[2026-03-22-RAG-Anything-파헤치기|RAG-Anything 파헤치기]]에서 자세히 다룬다. 그래프 조회를 Agent의 도구로 붙이는 방법은 [[Agent 사용 RAG+Tavily]]를, 다른 RAG 구성은 [[RAG+Groq]]를 참고한다.
