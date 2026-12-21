---
title: "Research: 한국어 임베딩·리랭커 비교 후보"
description: >
  블로그 코퍼스에서 비교할 dense, learned sparse, late interaction, 리랭커 후보를
  공개 점수로 좁힌 조사. Kaneo BLOG-28 판정과 BLOG-33 실측 비교의 입력이다.
when_to_read: >
  dense 산출물에 쓸 임베딩 모델을 고르거나 BLOG-33 실측 후보를 바꿀 때.
tags: [research, retrieval, embedding, reranker, korean, evaluation]
status: draft
updated: "2026-12-21"
owners: ["@syshin0116"]
refs: [../reference/retrieval-methods.md, ../adr/0008-chatbot-is-a-rag-evaluation-testbed.md]
template: research
---

# Research: 한국어 임베딩·리랭커 비교 후보

> 결정 문서가 아니다. Kaneo BLOG-28 판정과 BLOG-33(dense 후보 실측 비교)의 입력이다.
> 모든 점수는 모델 카드나 리더보드의 보고치이며 우리 평가셋에서 잰 값이 아니다.

> 조사일 2026-12-21. 라이선스, 파라미터 수, 리비전은 Hugging Face API(`/api/models/<id>`)로 확인했다.

## 근거로 쓴 표

주 근거는 KURE-v2 모델 카드의 MTEB(kor, v2) Retrieval 9개 과제 nDCG@10 표다. 카드에 따르면 단일 벡터 행은 공식 MTEB 결과 저장소에서 가져왔고, late interaction 행은 저자가 mteb와 PLAID로 직접 쟀다. 한 표 안에서 같은 과제로 비교되는 유일한 출처라서 이 표를 기준으로 삼고, 다른 수치는 참고로만 쓴다.

라이선스, 파라미터 수, 최신 리비전은 Hugging Face API(`/api/models/<id>`)에서 2026-12-21에 확인했다.

## Dense (단일 벡터)

| 모델 | 파라미터 | 차원 / 최대 길이 | 라이선스 | MTEB(kor,v2) Ret 평균 | 비고 |
| --- | --- | --- | --- | ---: | --- |
| dragonkue/snowflake-arctic-embed-l-v2.0-ko | 568M | 1024 / 8192 | Apache-2.0 | 0.7653 | 1B 이하 dense 중 1위. sentence-transformers, 쿼리에 `query: ` 접두어, 문서는 접두어 없음 |
| nlpai-lab/KURE-v1 | 568M | 1024 (bge-m3 기반) | MIT | 0.7616 | 접두어 없음. 같은 크기 대안 |
| Qwen/Qwen3-Embedding-4B | 4.0B | 가변(MRL) | Apache-2.0 | 0.7737 | 표의 dense 상위권. 4B라 맥미니 호스트 MPS에서만 현실적, Docker 16GB CPU fp32는 빠듯함 |
| BAAI/bge-m3 | 568M | 1024 | MIT | 0.7509 | 참고. sparse 출력도 있어 아래 sparse 후보와 겹침 |
| intfloat/multilingual-e5-small (현재) | 118M | 384 / 512 | MIT | 표에 없음 | 현재 고정된 대조군 |

참고: Qwen/Qwen3-Embedding-0.6B(Apache-2.0, 596M)는 이 표에 없어 한국어 점수를 확인하지 못했다. ko-embedding-leaderboard(7개 데이터셋 NDCG 평균)도 snowflake-ko 82.14, Qwen3-Embedding-4B 81.37, KURE-v1 80.76 순으로 같은 경향이지만 시점이 다를 수 있다.

## Learned sparse

| 모델 | 파라미터 | 라이선스 | 한국어 점수 | 비고 |
| --- | --- | --- | --- | --- |
| telepix/PIXIE-Splade-v1.0 | 149M | Apache-2.0 | MTEB(ko) 0.7025 (BM25 0.5071, opensearch multilingual v1 0.5358) | 개발사 자체 보고. sentence-transformers SparseEncoder, ModernBERT 기반 |
| BAAI/bge-m3 sparse 출력 | 568M | MIT | 한국어 sparse 단독 점수 미확인 | dense, sparse, multi-vector를 한 모델에서 냄. FlagEmbedding 필요 |
| opensearch-project/opensearch-neural-sparse-encoding-multilingual-v1 | 0.2B | 미확인 | MTEB(ko) 0.5358 (PIXIE 카드 표) | 하한선용 참고 |

"splade-ko"라는 이름의 공개 모델은 찾지 못했다. 방법론 점검의 splade-ko는 PIXIE-Splade 계열이나 sewoong/korean-neural-sparse-encoder(Apache-2.0, 337M, AWS 블로그 소개)를 가리킨 것으로 보인다.

## Late interaction (multi-vector)

| 모델 | 파라미터 | 라이선스 | MTEB(kor,v2) Ret 평균 | 비고 |
| --- | --- | --- | ---: | --- |
| nlpai-lab/KURE-v2 | 154M | Apache-2.0 | 0.8160 | 토큰당 128차원, MaxSim, 최대 8192 토큰. PyLate 필요 |
| yjoonjang/colbert-ko-en-v2 | 149M | Apache-2.0 | 0.8063 | KURE-v2와 저자가 겹침 |
| lightonai/mLateOn | 307M | 미확인 | 0.7906 | 다국어 |

이 표에서 late interaction 상위 두 모델(150M대)이 8B dense 모델보다 평균이 높다. 다만 이 행들은 저자 측정이라 dense 행과 측정 경로가 다르다.

## 리랭커

| 모델 | 파라미터 | 라이선스 | 한국어 근거 | 비고 |
| --- | --- | --- | --- | --- |
| dragonkue/bge-reranker-v2-m3-ko | 568M | Apache-2.0 | AutoRAG 한국어 금융 벤치에서 recall과 F1 최고(카드 자체 보고) | sentence-transformers CrossEncoder |
| BAAI/bge-reranker-v2-m3 | 568M | Apache-2.0 | 같은 벤치 top-1 F1 0.8772 | 기준선 |
| Qwen/Qwen3-Reranker-0.6B | 596M | Apache-2.0 | 한국어 단독 점수 없음(MMTEB-R 다국어 합산만) | transformers 직접 호출, CrossEncoder 아님 |

jina-reranker-v3.5는 CC-BY-NC-4.0이라 제외했다.

## 호스티드 모델

2026년에 나온 OpenAI 임베딩 모델은 찾지 못했다. 최신은 2024-01의 text-embedding-3-small/large다. 호스티드 모델은 가중치를 고정할 수 없어 재현성 기준에 맞지 않으므로 이번 후보에서 뺀다.

## 판정

공개 점수로는 첫 모델을 하나로 정하지 않는다. MTEB(kor, v2) Retrieval 9개 과제(AutoRAG, PubHealthQA, Ko-StrategyQA, LawIRKo, SQuADKorV1, Belebele, MrTidy, MLDR, MIRACL)는 금융·공공·의료·법률 PDF, 위키, 번역 QA라서 영어 기술 용어가 섞인 기술 블로그와 분포가 다르다. 점수 상당수도 저자 측정이다. 한국어 모델 카드([hyunseop/bge-m3-ko](https://huggingface.co/hyunseop/bge-m3-ko))와 임베딩 선택 가이드([arXiv 2607.23507](https://arxiv.org/pdf/2607.23507))도 자기 코퍼스 실측을 권한다. 이 레포는 비교 테스트베드([ADR-0008](../adr/0008-chatbot-is-a-rag-evaluation-testbed.md))이므로 실측해서 고른다.

- BLOG-33 실측 후보: snowflake-arctic-embed-l-v2.0-ko, KURE-v1, bge-m3(dense 출력). 대조군은 e5-small. 이긴 모델로 DB 비교(BLOG-26)의 고정 산출물을 만든다.
- bge-m3는 dense, sparse, multi-vector를 한 모델에서 내므로 방식 간 비교의 기준점이 된다. dense 단독 성능은 전용 모델보다 낮다는 보고가 있다(arXiv 2607.23507).
- 현재 known-item 질의셋은 위키링크 별칭에서 만들어 어휘 겹침이 많고 BM25에 유리하다. 주제형 질의셋(BLOG-34)을 함께 써야 dense 비교가 공정하다.
- 그 밖의 후보
  - dense: Qwen3-Embedding-4B (맥미니 호스트 MPS 조건)
  - learned sparse: PIXIE-Splade-v1.0, bge-m3 sparse
  - late interaction: KURE-v2, colbert-ko-en-v2 (PyLate 백엔드가 새로 필요)
  - reranker: bge-reranker-v2-m3-ko, bge-reranker-v2-m3, Qwen3-Reranker-0.6B

## 확인하지 못한 것

- 모든 한국어 점수는 모델 카드나 리더보드의 보고치다. 우리 평가셋에서는 아직 재지 않았다.
- multilingual-e5-small의 MTEB(kor, v2) 점수
- Qwen3-Embedding-0.6B, Qwen3-Reranker의 한국어 단독 점수
- bge-m3 sparse 출력의 한국어 단독 점수
- lightonai/mLateOn, opensearch multilingual sparse의 라이선스
- 맥미니에서의 실제 인코딩 시간과 메모리
- 2026년 Cohere, Voyage 등 다른 호스티드 모델의 한국어 결과(조사하지 않음)

## 출처

- KURE-v2 모델 카드(평가 표): https://huggingface.co/nlpai-lab/KURE-v2
- MTEB(kor, v2) 리더보드: https://mteb-leaderboard.hf.space/benchmark/MTEB(kor%2C%20v2)
- KURE-v1: https://huggingface.co/nlpai-lab/KURE-v1
- snowflake-arctic-embed-l-v2.0-ko: https://huggingface.co/dragonkue/snowflake-arctic-embed-l-v2.0-ko
- ko-embedding-leaderboard 소개: https://discuss.pytorch.kr/t/ko-embedding-leaderboard/11416
- Qwen3-Embedding: https://huggingface.co/Qwen/Qwen3-Embedding-4B , https://qwenlm.github.io/blog/qwen3-embedding
- PIXIE-Splade-v1.0: https://huggingface.co/telepix/PIXIE-Splade-v1.0
- AWS 한국어 SPLADE 블로그: https://aws.amazon.com/ko/blogs/tech/ko-splade-neural-sparse-opensearch-hybrid/
- colbert-ko-en-v2: https://huggingface.co/yjoonjang/colbert-ko-en-v2
- bge-reranker-v2-m3-ko: https://huggingface.co/dragonkue/bge-reranker-v2-m3-ko
- jina-reranker-v3.5: https://jina.ai/ko/models/jina-reranker-v3.5/
- OpenAI 임베딩 모델 발표(2024-01): https://openai.com/index/new-embedding-models-and-API-updates/
- [hyunseop/bge-m3-ko](https://huggingface.co/hyunseop/bge-m3-ko)
- [Choosing a Text Embedding Model (arXiv 2607.23507)](https://arxiv.org/pdf/2607.23507)
