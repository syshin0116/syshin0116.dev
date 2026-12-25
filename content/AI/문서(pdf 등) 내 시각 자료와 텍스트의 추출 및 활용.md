---
title: 문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용
date: 2024-07-23
tags:
- AI
- rag
- multimodal
- PDF
- pdf-parser
draft: false
enableToc: true
description: 문서 속 표와 그림을 RAG에서 검색하는 방식을 비교한다. 이미지 임베딩, 이미지 요약, ColPali의 페이지 이미지 검색을 다룬다.
summary: "표와 그림이 있는 문서를 RAG로 다루는 방식을 비교한다. 이미지를 직접 임베딩하는 방식, 요약으로 검색하고 요약이나 원본을 전달하는 방식, 페이지 이미지를 통째로 검색하는 ColPali의 차이와 선택 기준을 정리하고, 요약과 원본을 연결하는 MultiVector Retriever를 설명한다."
published: 2024-07-23
modified: 2026-12-25
---
그래프, 표, 그림에는 본문에 없는 정보가 들어 있는 경우가 많다. 텍스트만 추출해 RAG(Retrieval-Augmented Generation)를 구성하면 이 정보는 검색되지 않거나 구조를 잃은 채 LLM에 전달된다. GPT-4V, GPT-4o처럼 이미지를 함께 읽는 LLM이 나오면서 시각 자료까지 검색하고 전달하는 멀티모달 RAG가 가능해졌다.

이 글은 시각 자료를 검색하는 방식을 비교한다. 텍스트 위주의 문서에 그림이 섞여 있으면 이미지 요약으로 검색하고 원본 이미지를 LLM에 전달하는 방식이 기존 텍스트 RAG에 붙이기 쉽다. 레이아웃 자체가 중요한 문서라면 페이지를 이미지로 검색하는 ColPali를 검토한다. PDF에서 표와 그림을 꺼내 요약하는 코드는 [[문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용 연구|PDF 요소 추출과 요약 구현]]에 따로 정리했다.

## 텍스트 추출만 쓸 때 잃는 정보

아래 PDF 페이지의 하단에는 연도별 판매 대수 표가 있다.

![연도별 판매 대수 표가 포함된 PDF 보고서 페이지](https://i.imgur.com/ZMTUlU3.png)

이 페이지를 텍스트로 추출해 검색 결과로 표시하면 다음과 같다.

![같은 표가 공백으로 구분된 문자열로 추출되어 행과 열의 경계가 흐려진 검색 결과](https://i.imgur.com/zyp2jfb.png)

숫자는 남았지만 행과 열의 경계가 사라져, 한 행이 두 줄로 나뉘고 표 제목은 마지막 행 뒤에 붙었다. LLM이 특정 연도의 값을 물었을 때 옆 열의 값을 고르기 쉬운 형태다. 차트와 사진은 텍스트 레이어가 없으면 추출 결과에서 아예 빠진다.

## 멀티모달 RAG의 구성 방식

[LangChain이 정리한 방식](https://blog.langchain.dev/semi-structured-multi-modal-rag/)은 무엇을 임베딩하고 무엇을 LLM에 전달하는지에 따라 셋으로 나뉜다.

| 방식 | 임베딩 대상 | LLM에 전달하는 것 | 적합한 조건 |
|---|---|---|---|
| 1. Retrieve Raw Image | 이미지와 텍스트(CLIP 등 다중 모달 임베딩) | 원본 이미지, 텍스트 조각 | 사진처럼 이미지 자체의 유사도가 의미 있는 자료 |
| 2. Retrieve Image Summary | 이미지 요약 텍스트 | 요약과 텍스트 조각 | 답변 단계에서 다중 모달 LLM을 쓸 수 없는 환경 |
| 3. Retrieve Raw Image + Image Summary | 이미지 요약 텍스트(원본 이미지 참조 포함) | 원본 이미지, 텍스트 조각 | 기존 텍스트 임베딩을 유지하면서 그림의 세부 값까지 읽어야 하는 문서 |

이미지 요약은 GPT-4V, GPT-4o, LLaVA, FUYU 같은 다중 모달 LLM으로 만든다.

![문서에서 이미지, 표, 텍스트를 분리해 임베딩한 뒤 세 방식으로 검색하고 답변을 생성하는 멀티모달 RAG 파이프라인](https://i.imgur.com/rqUfDaj.png)

그림의 Option 2와 3은 검색까지 같고, 답변 LLM에 요약을 주는지 원본 이미지를 주는지가 다르다. 요약에 없는 수치는 방식 2로는 답할 수 없다. 방식 3은 원본을 다시 읽으므로 이 문제가 없지만, 요약에 드러나지 않은 내용으로는 애초에 검색되지 않는다. 두 방식 모두 요약 프롬프트에 축 이름, 단위, 항목명을 포함하라고 지시해야 검색 적중률을 확보할 수 있다.

## MultiVector Retriever로 요약과 원본 연결

방식 3처럼 요약으로 검색하고 원본을 전달하려면 둘을 잇는 저장 구조가 필요하다. LangChain의 MultiVector Retriever는 검색용 벡터를 벡터 스토어에, 원본 텍스트, 표, 이미지를 문서 저장소(docstore)에 두고 같은 ID로 연결한다.

![문서에서 나눈 텍스트, 표, 이미지의 원본은 Doc Store에, 요약의 임베딩은 Vector Store에 저장하고 MultiVector Retriever가 둘을 함께 조회하는 구조](https://i.imgur.com/oagBKKs.png)

한 문서에 벡터를 여러 개 연결할 수 있으므로 검색용 표현을 목적에 맞게 고른다.

- Smaller Chunks(작은 조각): `RecursiveCharacterTextSplitter` 등으로 문서를 잘게 나눠 임베딩하고, 검색되면 원래의 큰 문서를 반환한다. 좁은 내용을 찾으면서 답변에는 넓은 문맥이 필요할 때 쓴다.
- Summary(요약): `ChatOpenAI` 등으로 만든 요약을 임베딩한다. 표와 이미지처럼 원문을 그대로 임베딩하기 어려운 자료에 맞는다.
- Hypothetical Questions(가설 질문): 문서로 답할 수 있는 질문을 만들어 임베딩한다. 사용자의 질문과 문서의 문체가 많이 다를 때 쓴다.

요약과 가설 질문은 문서마다 LLM을 호출해야 하므로 색인 비용이 든다.

## ColPali의 페이지 이미지 검색

앞의 방식은 모두 PDF를 요소로 나누는 파싱을 거친다. [ColPali](https://arxiv.org/abs/2407.01449)는 이 과정을 생략하고 페이지 이미지를 비전 언어 모델로 바로 임베딩한다.

### Late Interaction의 매칭 방식

![질의와 문서의 모든 토큰을 함께 인코딩하는 All-to-all Interaction과, 따로 인코딩한 뒤 MaxSim으로 비교하는 Late Interaction의 구조 비교](https://i.imgur.com/IxwVgOJ.jpeg)

ColPali는 ColBERT의 Late Interaction을 사용한다. 질의와 문서를 따로 인코딩해 토큰마다 벡터를 남기고, 검색할 때 질의 토큰별로 가장 비슷한 문서 벡터의 점수(MaxSim)를 더한다. 문서 임베딩을 미리 만들어 둘 수 있어 질의마다 문서를 다시 인코딩하지 않으면서도, 벡터 하나로 압축하는 방식보다 세밀하게 비교한다. ColPali에서는 문서 토큰 자리에 페이지 이미지의 패치가 들어간다.

### 단계별 성능

논문은 구성 요소를 하나씩 더하며 ViDoRe 벤치마크에서 비교했다. 표의 값은 10개 과제의 평균 NDCG@5다.

| 구성 | 추가한 요소 | 평균 NDCG@5 |
|---|---|---|
| Unstructured + OCR, BM25 | 텍스트 추출 기반 비교 대상 | 65.5 |
| Unstructured + 캡션, BGE-M3 | 이미지 설명을 더한 비교 대상 | 67.0 |
| SigLIP | 이미지-텍스트 쌍으로 사전학습한 bi-encoder | 51.4 |
| BiSigLIP | 문서 검색 데이터로 파인튜닝 | 58.6 |
| BiPali | 이미지 패치를 [PaliGemma](https://arxiv.org/pdf/2407.07726)의 LLM에 통과 | 58.8 |
| ColPali | Late Interaction | 81.3 |

벡터 하나로 비교하는 BiPali까지는 텍스트 추출 방식보다 낮고, Late Interaction을 더했을 때 앞선다.

### 비용과 한계

- 색인 속도: 논문의 NVIDIA L4 환경에서 페이지당 0.39초로, 레이아웃 분석, OCR, 캡션 생성을 거치는 방식의 7.22초보다 짧다.
- 저장 용량: 패치마다 벡터를 저장하므로 페이지당 257.5KB가 필요하다. BGE-M3는 8.60KB다. 논문은 풀링이나 이진 양자화로 줄이는 방법을 함께 제시한다.
- 검색 단위: 페이지까지만 찾는다. 페이지 안의 특정 문단이나 표를 인용하려면 별도 처리가 필요하다.
- 언어: ViDoRe의 평가 언어는 영어와 프랑스어다. 한국어 문서에는 자체 평가 세트로 확인한 뒤 적용해야 한다.

차트만 따로 해석해야 한다면 차트 데이터로 인스트럭션 튜닝한 [ChartGemma](https://huggingface.co/spaces/ahmed-masry/ChartGemma) 같은 모델도 있다. 이 모델은 검색된 차트를 읽는 단계에 쓴다.

## 방식 선택 기준

| 문서와 환경 | 먼저 시도할 방식 |
|---|---|
| 텍스트가 대부분이고 표와 그림이 일부 | 요약으로 검색하고 원본을 전달(방식 3) |
| 답변 LLM이 텍스트만 처리 | 요약으로 검색하고 요약을 전달(방식 2) |
| 사진, 도면처럼 이미지 간 유사도로 찾는 자료 | 다중 모달 임베딩(방식 1) |
| 스캔본, 슬라이드, 인포그래픽처럼 파싱이 자주 실패하는 문서 | ColPali 계열의 페이지 이미지 검색 |

ColPali로 페이지를 찾고 텍스트 검색으로 문단을 좁히는 식으로 섞어 쓸 수도 있다. 어느 방식이든 정답 페이지를 아는 질문을 표, 차트, 본문별로 나눠 만들고, 검색 실패와 해석 실패를 따로 기록해야 바꿀 단계를 알 수 있다.

## 참고 자료

- 유튜브 테디노트
    - [GPT4o를 사용하여 PDF 내 표와 이미지를 참고하여 답변하는 멀티모달 RAG](https://youtu.be/U_f4-Br3_Y0?si=Q-cRhXih576BoDcg)
    - [https://www.youtube.com/watch?v=0C0FL0iFd1E](https://www.youtube.com/watch?v=0C0FL0iFd1E)
- LangChain 관련
    - [LangChain Multi-modal Inputs 문서](https://python.langchain.com/v0.2/docs/how_to/multimodal_inputs/)
    - [LangChain Cookbook - multi_modal_output_agent.ipynb](https://github.com/langchain-ai/langchain/blob/master/cookbook/multi_modal_output_agent.ipynb)
    - [https://blog.langchain.dev/semi-structured-multi-modal-rag/](https://blog.langchain.dev/semi-structured-multi-modal-rag/)
- DeepLearning.AI
    - [building-multimodal-search-and-rag](https://learn.deeplearning.ai/courses/building-multimodal-search-and-rag)
- PyPDF2
    - [PyPDF2 Documentation](https://pypdf2.readthedocs.io/)
- Colpali / Vidore
    - Github: [https://github.com/illuin-tech/colpali](https://github.com/illuin-tech/colpali)
    - Paper: [https://arxiv.org/pdf/2407.01449v2](https://arxiv.org/pdf/2407.01449v2)
    - HuggingFace Model: [https://huggingface.co/vidore](https://huggingface.co/vidore)
    - Vidore-benchmark: [https://github.com/illuin-tech/vidore-benchmark](https://github.com/illuin-tech/vidore-benchmark)
    - [https://arxiv.org/abs/2407.01449](https://arxiv.org/abs/2407.01449)
- ChartGemma
    - [PapersWithCode](https://paperswithcode.com/paper/chartgemma-visual-instruction-tuning-for)
    - [HuggingFace Space Demo](https://huggingface.co/spaces/ahmed-masry/ChartGemma)
- 기타
    - [https://medium.com/@abatutin/is-the-langchain-multi-vector-retriever-worth-it-0c8565e8a8fd](https://medium.com/@abatutin/is-the-langchain-multi-vector-retriever-worth-it-0c8565e8a8fd)
    - 발표 자료: [https://docs.google.com/presentation/d/1X4UjKIj8Hf5h80QgvwKSLM2jNsW_X3YIlArYWhyv5UU/edit?usp=sharing](https://docs.google.com/presentation/d/1X4UjKIj8Hf5h80QgvwKSLM2jNsW_X3YIlArYWhyv5UU/edit?usp=sharing)
    - [https://medium.aiplanet.com/multimodal-rag-using-langchain-expression-language-and-gpt4-vision-8a94c8b02d21](https://medium.aiplanet.com/multimodal-rag-using-langchain-expression-language-and-gpt4-vision-8a94c8b02d21)
