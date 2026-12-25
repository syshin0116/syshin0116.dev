---
title: "Research: 한국어 임베딩·리랭커 비교 후보"
description: >
  블로그 코퍼스에서 비교할 dense, learned sparse, late interaction, 리랭커 후보를
  공개 점수로 좁힌 조사와 known-item 실측. Kaneo BLOG-28 판정과 BLOG-33, BLOG-35
  비교의 입력이다.
when_to_read: >
  dense 산출물에 쓸 임베딩 모델을 고르거나 BLOG-33 실측 후보를 바꿀 때.
tags: [research, retrieval, embedding, reranker, korean, evaluation]
status: draft
updated: "2026-12-23"
owners: ["@syshin0116"]
refs: [../reference/retrieval-methods.md, ../adr/0008-chatbot-is-a-rag-evaluation-testbed.md]
template: research
---

# Research: 한국어 임베딩·리랭커 비교 후보

> 결정 문서가 아니다. Kaneo BLOG-28 판정과 BLOG-33(dense 후보 실측 비교)의 입력이다.
> "측정 결과" 절을 뺀 모든 점수는 모델 카드나 리더보드의 보고치이며 우리 평가셋에서 잰 값이 아니다.

> 조사일 2026-12-21, 보완 2026-12-23.

## 근거로 쓴 표

주 근거는 KURE-v2 모델 카드의 MTEB(kor, v2) Retrieval 9개 과제 nDCG@10 표다. 카드에 따르면 단일 벡터 행은 공식 MTEB 결과 저장소에서 가져왔고, late interaction 행은 저자가 mteb와 PLAID로 직접 쟀다. 한 표 안에서 같은 과제로 비교되는 유일한 출처라서 이 표를 기준으로 삼고, 다른 수치는 참고로만 쓴다.

라이선스, 파라미터 수, 최신 리비전은 Hugging Face API(`/api/models/<id>`)에서 확인했다. KURE-v3, KURE-Sparse-nano, Qwen3-Embedding-0.6B의 점수는 [KURE-v3](https://huggingface.co/nlpai-lab/KURE-v3)와 [KURE-Sparse-nano](https://huggingface.co/nlpai-lab/KURE-Sparse-nano) 카드에 실린 같은 9개 과제 표에서 옮겼다.

## Dense (단일 벡터)

| 모델 | 파라미터 | 차원 / 최대 길이 | 라이선스 | MTEB(kor,v2) Ret 평균 | 비고 |
| --- | --- | --- | --- | ---: | --- |
| nlpai-lab/KURE-v3 | 1.14B | 2048 (MRL 1024, 512, 256) / 8192 | Apache-2.0 | 0.8027 | 2026-10-15 공개. 저자 보고치. 쿼리 `query: `, 문서 `passage: ` 접두어. 가중치가 bfloat16이라 CPU에서는 float32로 올려야 한다 |
| dragonkue/snowflake-arctic-embed-l-v2.0-ko | 568M | 1024 / 8192 | Apache-2.0 | 0.7653 | sentence-transformers, 쿼리에 `query: ` 접두어, 문서는 접두어 없음 |
| nlpai-lab/KURE-v1 | 568M | 1024 (bge-m3 기반) | MIT | 0.7616 | 접두어 없음. 같은 크기 대안 |
| Qwen/Qwen3-Embedding-4B | 4.0B | 가변(MRL) | Apache-2.0 | 0.7737 | 표의 dense 상위권. 4B라 맥미니 호스트 MPS에서만 현실적, Docker 16GB CPU fp32는 빠듯함 |
| Qwen/Qwen3-Embedding-0.6B | 596M | 가변(MRL) | Apache-2.0 | 0.7140 | KURE-v3 카드 표 |
| BAAI/bge-m3 | 568M | 1024 | MIT | 0.7509 | 한국어 전용이 아닌 다국어 모델. sparse 출력도 있어 아래 sparse 후보와 겹침 |
| intfloat/multilingual-e5-small (현재) | 118M | 384 / 512 | MIT | 표에 없음 | 현재 고정된 대조군 |

ko-embedding-leaderboard(7개 데이터셋 NDCG 평균)도 snowflake-ko 82.14, Qwen3-Embedding-4B 81.37, KURE-v1 80.76 순으로 같은 경향이지만 시점이 다를 수 있다.

## Learned sparse

| 모델 | 파라미터 | 라이선스 | 한국어 점수 | 비고 |
| --- | --- | --- | --- | --- |
| nlpai-lab/KURE-Sparse-nano | 149M | Apache-2.0 | MTEB(kor, v2) Ret 0.7716 | 2026-10-08 공개. 저자 보고치. SparseEncoder로 쓰지만 카드 예시가 `trust_remote_code=True`라 등록 전에 원격 코드를 검토해야 한다 |
| telepix/PIXIE-Splade-v1.5 | 149M | Apache-2.0 | MTEB(ko) 0.7671 | 2026-04-22 공개. 개발사 자체 보고. SparseEncoder, 최대 5632 토큰 |
| telepix/PIXIE-Splade-v1.0 | 149M | Apache-2.0 | MTEB(ko) 0.7025 (BM25 0.5071) | v1.5 카드의 같은 표. v1.5로 대체 |
| yjoonjang/splade-ko-v1 | 149M | Apache-2.0 | 카드의 한국어 과제별 점수 참고 | 2025-10-04 공개. skt/A.X-Encoder-base 기반 SparseEncoder |
| BAAI/bge-m3 sparse 출력 | 568M | MIT | 한국어 sparse 단독 점수 미확인 | dense, sparse, multi-vector를 한 모델에서 냄. FlagEmbedding 필요 |
| opensearch-project/opensearch-neural-sparse-encoding-multilingual-v1 | 167M | Apache-2.0 | MTEB(ko) 0.5358 (PIXIE 카드 표) | 하한선용 참고 |

방법론 점검에 나온 splade-ko는 [yjoonjang/splade-ko-v1](https://huggingface.co/yjoonjang/splade-ko-v1)이다. sewoong의 한국어 sparse 모델은 둘이고 크기가 다르다. [korean-neural-sparse-encoder](https://huggingface.co/sewoong/korean-neural-sparse-encoder)는 149M, [korean-neural-sparse-encoder-base-klue-large](https://huggingface.co/sewoong/korean-neural-sparse-encoder-base-klue-large)는 337M이며 둘 다 Apache-2.0이다.

## Late interaction (multi-vector)

| 모델 | 파라미터 | 라이선스 | MTEB(kor,v2) Ret 평균 | 비고 |
| --- | --- | --- | ---: | --- |
| nlpai-lab/KURE-v2 | 154M | Apache-2.0 | 0.8160 | 토큰당 128차원, MaxSim, 최대 8192 토큰. PyLate 필요 |
| yjoonjang/colbert-ko-en-v2 | 149M | Apache-2.0 | 0.8063 | KURE-v2와 저자가 겹침 |
| lightonai/mLateOn | 307M | Apache-2.0 | 0.7906 | 다국어 |

이 표에서 late interaction 상위 두 모델(150M대)이 8B dense 모델보다 평균이 높다. 다만 이 행들은 저자 측정이라 dense 행과 측정 경로가 다르다.

[sentence-transformers 6.0](https://github.com/huggingface/sentence-transformers/releases/tag/v6.0.0)(2026-08-18)부터 `MultiVectorEncoder`가 PyLate와 Stanford ColBERT 체크포인트를 바로 읽는다. 이 레포는 5.6.0에 고정되어 있어, late interaction을 구현할 때 PyLate를 추가할지 6으로 올릴지 정해야 한다. 올리면 dense 방법의 지문이 모두 바뀐다.

## 리랭커

| 모델 | 파라미터 | 라이선스 | 한국어 근거 | 비고 |
| --- | --- | --- | --- | --- |
| nlpai-lab/KURE-Reranker-nano | 149M | Apache-2.0 | 카드 표 0.8757 (bge-reranker-v2-m3 0.8518, Qwen3-Reranker-0.6B 0.8528, bge-reranker-v2-m3-ko 0.8199) | 2026-09-09 공개. 저자 보고치. CrossEncoder |
| dragonkue/bge-reranker-v2-m3-ko | 568M | Apache-2.0 | AutoRAG 한국어 금융 벤치에서 recall과 F1 최고(카드 자체 보고) | sentence-transformers CrossEncoder |
| BAAI/bge-reranker-v2-m3 | 568M | Apache-2.0 | 같은 벤치 top-1 F1 0.8772 | 기준선 |
| Qwen/Qwen3-Reranker-0.6B | 596M | Apache-2.0 | KURE-Reranker-nano 카드 표 0.8528 | 카드에 sentence-transformers CrossEncoder 사용 예시가 있다 |

jina-reranker-v3.5는 CC-BY-NC-4.0이라 제외했다.

## 호스티드 모델

2026년에 나온 OpenAI 임베딩 모델은 찾지 못했다. 최신은 2024-01의 text-embedding-3-small/large다. 호스티드 모델은 가중치를 고정할 수 없어 재현성 기준에 맞지 않으므로 이번 후보에서 뺀다.

## 판정

공개 점수로는 첫 모델을 하나로 정하지 않는다. MTEB(kor, v2) Retrieval 9개 과제(AutoRAG, PubHealthQA, Ko-StrategyQA, LawIRKo, SQuADKorV1, Belebele, MrTidy, MLDR, MIRACL)는 금융·공공·의료·법률 PDF, 위키, 번역 QA라서 영어 기술 용어가 섞인 기술 블로그와 분포가 다르다. 점수 상당수도 저자 측정이다. 이 레포는 비교 테스트베드([ADR-0008](../adr/0008-chatbot-is-a-rag-evaluation-testbed.md))이므로 실측해서 고른다.

- 실측 후보: snowflake-arctic-embed-l-v2.0-ko, KURE-v1, bge-m3(dense 출력), KURE-v3. 대조군은 e5-small. 여기서 고른 모델로 DB 비교(BLOG-26)의 고정 산출물을 만든다.
- bge-m3는 dense, sparse, multi-vector를 한 모델에서 내므로 방식 간 비교의 기준점이 된다. [arXiv 2607.23507](https://arxiv.org/abs/2607.23507)에서는 bge-m3의 dense 점수가 낮지만, 그 실측은 영어 BEIR 하위 과제 4개뿐이라 한국어 코퍼스의 근거로 쓰지 않는다.
- known-item 질의셋은 위키링크 별칭에서 만들어 질문이 짧고 표현이 고르지 않다. 주제형 질의셋(BLOG-34)을 함께 봐야 한다.
- 그 밖의 후보
  - dense: Qwen3-Embedding-4B (맥미니 호스트 MPS 조건)
  - learned sparse: KURE-Sparse-nano, PIXIE-Splade-v1.5, splade-ko-v1, bge-m3 sparse
  - late interaction: KURE-v2, colbert-ko-en-v2 (PyLate나 sentence-transformers 6 필요)
  - reranker: KURE-Reranker-nano, bge-reranker-v2-m3-ko, bge-reranker-v2-m3, Qwen3-Reranker-0.6B

## 측정 결과 (BLOG-33, BLOG-35, known-item)

2026-12-23에 MacBook(Apple M4 Pro, 48GB, CPU float32)에서 `known-item-alias-v1` 101개 질의(정답에 위키 페이지 포함, 자기 링크나 대상이 모호한 23개 후보는 질의셋 생성 때 제외)로 sweep하고 `verify-run`을 통과했다. 로컬 실행이라 공개 기준을 거치지 않았고, [retrieval-methods.md](../reference/retrieval-methods.md)의 Results 표에는 넣지 않는다.

- run `sha256:085e403b9b8a5849ea40d835a7606fe10bca7904428021ee09818045060153d9`, result digest `sha256:38107661536521fbcb71a01e73328a728b67b6628c205c78bba464761a09f5c6`
- content tree `dd7a5e173be06b56de8ba14ac3db60205bb60bae`, 문서 339개
- 이 측정 뒤 글 36편이 개정되어(content tree `24f00504`) 질의셋이 127개 질의, 정답 문서 78개로 바뀌었다. 아래 수치는 개정 전 코퍼스의 값이고 새 코퍼스에서는 아직 재지 않았다.
- KURE-v3를 뺀 방법들의 지문과 질의별 순위는 BLOG-33 실행(run `sha256:48f272e5…`)과 같다. 이 방법들의 벡터는 그때 만든 것을 v2 산출물 형식으로 옮겨 썼고, KURE-v3만 새로 인코딩했다.

| 방법 | hit@1 | hit@5 | hit@10 | MRR@10 | 코퍼스 인코딩 | 피크 RSS |
|---|---:|---:|---:|---:|---:|---:|
| bm25 | 0.297 | 0.802 | 0.901 | 0.523 | - | - |
| dense-multilingual-e5-small (대조군, 512 토큰) | 0.614 | 0.812 | 0.881 | 0.699 | 10초 | 1.4GB |
| dense-arctic-ko@exact | 0.683 | 0.832 | 0.861 | 0.746 | 714초 | 6.2GB |
| dense-kure-v1@exact | 0.663 | 0.832 | 0.871 | 0.742 | 648초 | 6.7GB |
| dense-bge-m3@exact | 0.673 | 0.871 | 0.891 | 0.754 | 643초 | 6.2GB |
| dense-kure-v3@exact | 0.693 | 0.871 | 0.911 | 0.774 | 1488초 | 11.9GB |
| rrf-bm25-dense-multilingual-e5-small | 0.535 | 0.851 | 0.881 | 0.672 | - | - |
| rrf-bm25-dense-arctic-ko@exact | 0.485 | 0.842 | 0.881 | 0.653 | - | - |
| rrf-bm25-dense-kure-v1@exact | 0.545 | 0.861 | 0.901 | 0.695 | - | - |
| rrf-bm25-dense-bge-m3@exact | 0.564 | 0.881 | 0.911 | 0.705 | - | - |
| rrf-bm25-dense-kure-v3@exact | 0.545 | 0.871 | 0.901 | 0.693 | - | - |

인코딩 시간과 피크 RSS는 코퍼스 전체를 한 번 임베딩하는 프로세스를 `/usr/bin/time -l`로 잰 값이다. KURE-v3는 테스트를 함께 돌리는 동안 쟀으므로 시간이 실제보다 길 수 있다. 맥미니에서는 재지 않았다.

### 짝지은 비교

`blogeval compare-run`으로 같은 질의끼리 비교했다. 101개 질의의 정답 문서는 60개뿐이고 한 문서에 별칭이 8개 붙은 경우도 있어서, 신뢰구간은 정답 문서 단위로 다시 뽑아 구했다. Holm 보정은 기준 방법 하나를 나머지 10개와 5개 지표에서 비교한 50건 전체에 건다.

| 비교 (앞 : 뒤만 맞힌 질의) | hit@1 | hit@5 | hit@10 | hit@5 차이의 95% 구간 | hit@5 p | hit@5 Holm p |
|---|---:|---:|---:|---:|---:|---:|
| kure-v3 : e5-small | 12 : 4 | 6 : 0 | 4 : 1 | 0.012 ~ 0.109 | 0.031 | 1.00 |
| bge-m3 : e5-small | 11 : 5 | 6 : 0 | 3 : 2 | 0.021 ~ 0.103 | 0.031 | 1.00 |
| kure-v3 : bge-m3 | 7 : 5 | 2 : 2 | 4 : 2 | -0.029 ~ 0.027 | 1.00 | 1.00 |
| kure-v3 : arctic-ko | 6 : 5 | 5 : 1 | 7 : 2 | -0.011 ~ 0.100 | 0.22 | 1.00 |
| kure-v3 : kure-v1 | 7 : 4 | 5 : 1 | 7 : 3 | -0.010 ~ 0.095 | 0.22 | 1.00 |
| e5-small : bm25 | 36 : 4 | 7 : 6 | 3 : 5 | -0.062 ~ 0.087 | 1.00 | 1.00 |

보정 후에도 남는 차이는 1위 정확도와 MRR에서 dense가 BM25를 앞선다는 것이다. dense 단독 다섯 방법 모두 BM25 대비 hit@1과 MRR@10의 Holm p가 0.01보다 작다. hit@5와 hit@10에서는 BM25와의 차이를 확인하지 못했다.

후보가 e5-small보다 낫다는 근거는 아직 약하다. 앞서 이 문서는 bge-m3의 e5-small 대비 우세(hit@5 6:0, p 0.031)에는 근거가 있다고 썼는데, 그때 한 세 번의 비교만 보정해도 p는 0.094다. 보정 전 값이 가장 작은 KURE-v3의 MRR@10(24:6, p 0.0014)도 50건 보정 후에는 0.067이다. 후보 넷 사이의 순위도 이 질의셋으로는 가릴 수 없다.

### 해석할 때 주의할 점

- 별칭 질의셋은 hit@1에서 BM25에 불리하다. BM25의 1위 오답 71건 가운데 36건은 그 별칭으로 링크를 건 페이지다. 별칭 문구가 본문에 그대로 있어서 정답 문서보다 앞에 온다. 이 페이지들을 순위에서 빼면 hit@1은 BM25 0.495, e5-small 0.624로 좁혀진다. 그래서 BM25와 dense의 hit@1 차이에는 질의셋을 만든 방식이 섞여 있다.
- e5-small은 512 토큰에서 잘려 코퍼스 토큰의 약 16%만 보고, 1024차원 후보 셋은 8192 토큰으로 약 90%를 본다(중앙값 1971 토큰, 8192 초과 27편). 후보와 e5-small의 차이에는 모델과 문맥 길이의 차이가 섞여 있다.

### 잠정 판정

BLOG-26에 쓸 고정 산출물은 정하지 않고 `dense-bge-m3`와 `dense-kure-v3`를 후보로 남긴다. 두 모델은 hit@5가 같고 나머지 지표의 차이도 구분되지 않는다. bge-m3는 sparse와 multi-vector 출력도 내서 방식 간 비교의 기준점이 되고 파라미터가 절반이며, KURE-v3는 관측값이 hit@1, hit@10, MRR@10에서 가장 높다. 주제형 질의셋(BLOG-34)의 채점이 끝나면 다시 정한다.

### KURE-v3 실행 확인

고정된 sentence-transformers 5.6.0과 transformers 5.14.1에서 `trust_remote_code` 없이 돌아간다. 저장소에 원격 코드 파일이 없고, 모델 카드의 예시 점수 [0.5386, 0.0152, -0.0211]이 CPU float32에서 [0.5386, 0.0148, -0.0206]으로 나온다. 카드보다 한 패치 낮은 sentence-transformers라는 경고와 `apply_yarn_scaling` 키를 모른다는 경고가 뜬다. M4 Pro CPU에서 348토큰 문서 하나를 인코딩하는 데 float32는 1.1초, 저장된 형식인 bfloat16은 7.9초가 걸려 float32로 고정했다.

이 문서의 측정은 모두 위 버전에서 했다. 2026-12-25에 sentence-transformers 6.3.0, transformers 5.27.1, torch 2.16.0, numpy 2.5.5로 올리면서 글 38편과 `topic-v2` 질의 46개의 벡터를 비교했다. 다섯 모델 모두 성분 차이가 최대 2.1e-6이고 질의별 상위 10개 순위가 같았다.

## 확인하지 못한 것

- 위 측정 결과 절을 제외한 한국어 점수는 모델 카드나 리더보드의 보고치다. 주제형 질의셋에서는 아직 재지 않았다.
- multilingual-e5-small의 MTEB(kor, v2) 점수
- bge-m3 sparse 출력의 한국어 단독 점수
- 맥미니에서의 실제 인코딩 시간과 메모리 (MacBook 값만 있음)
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
- KURE-v3: https://huggingface.co/nlpai-lab/KURE-v3
- KURE-Sparse-nano: https://huggingface.co/nlpai-lab/KURE-Sparse-nano
- PIXIE-Splade-v1.5: https://huggingface.co/telepix/PIXIE-Splade-v1.5
- KURE-Reranker-nano: https://huggingface.co/nlpai-lab/KURE-Reranker-nano
- Qwen3-Reranker-0.6B: https://huggingface.co/Qwen/Qwen3-Reranker-0.6B
- mLateOn: https://huggingface.co/lightonai/mLateOn
- OpenSearch multilingual sparse: https://huggingface.co/opensearch-project/opensearch-neural-sparse-encoding-multilingual-v1
- sentence-transformers 6.0 릴리스: https://github.com/huggingface/sentence-transformers/releases/tag/v6.0.0
- [Choosing a Text Embedding Model (arXiv 2607.23507)](https://arxiv.org/pdf/2607.23507)
