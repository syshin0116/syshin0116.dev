---
title: RAG용 PDF Loader 비교
date: 2024-05-22
tags:
- rag
- langchain
- pymupdf
- pypdflium2
- document-loader
- PDF
- pdf-parser
draft: false
enableToc: true
description: LangChain의 PyMuPDFLoader와 PyPDFium2Loader를 라이선스, 추출 기능, 속도 기준으로 비교하고 선택 기준을 정리한다.
summary: "RAG 시스템의 성능은 PDF 문서에서 텍스트와 이미지를 정확하게 추출하는지에 크게 의존한다. 이미지와 표 추출까지 필요하면 PyMuPDF가 유리하지만 상용 프로젝트에서는 AGPL 조건이나 상용 라이선스 비용을 확인해야 한다. 텍스트만 필요하고 라이선스 제약을 피하려면 PyPDFium2가 적합하다."
published: 2024-05-22
modified: 2026-12-25
---
## 개요

RAG의 성능을 높이는 기법은 많지만, 원본 자료에서 Document를 얼마나 잘 가져오는지가 먼저다. Hallucination 확인, 자세한 출처 표기, 알맞은 이미지 추출이 모두 PDF Loader의 결과에 달려 있다. 이 글은 [[LangChain]]의 PDF Loader 중 PyMuPDF와 PyPDFium2를 비교한다.

라이선스가 문제되지 않거나 이미지와 표 추출까지 필요하면 PyMuPDF를, 상용 서비스에서 텍스트만 뽑으면 되고 라이선스 비용을 피해야 하면 PyPDFium2를 먼저 검토한다.

## 비교

| 항목 | PyMuPDFLoader | PyPDFium2Loader |
|---|---|---|
| 기반 엔진 | MuPDF (C) | PDFium |
| 라이선스 | [AGPL 또는 상용 라이선스](https://pymupdf.readthedocs.io/en/latest/about.html#license-and-copyright) | [Apache-2.0 또는 BSD-3-Clause](https://github.com/pypdfium2-team/pypdfium2#licensing) |
| 텍스트 추출 | 지원 | 지원 |
| 이미지 추출 옵션 | `extract_images` | `extract_images` |
| 표 추출 옵션 | `extract_tables` (csv, markdown, html) | 없음 |

추출 옵션은 LangChain의 [로더 소스](https://github.com/langchain-ai/langchain-community/blob/main/libs/community/langchain_community/document_loaders/pdf.py)를 기준으로 적었다.

### PyMuPDF

PyMuPDF는 C로 작성된 MuPDF를 감싼 라이브러리로, 빠른 처리 속도와 정확한 텍스트 및 이미지 추출이 장점이다. 주요 고객사로 OpenAI, Notion, Anthropic이 소개된다.

아래는 PyMuPDF 문서에 실린 성능 비교다. PDF 8개, 총 7,031페이지에서 텍스트를 추출하는 데 PyMuPDF는 8.01초, PDFMiner는 227.27초가 걸렸다. 개발사가 직접 측정한 값이며 PyPDFium2는 비교 대상에 없다.

![PyMuPDF 문서의 복사, 텍스트 추출, 렌더링 시간 비교. 세 항목 모두 PyMuPDF가 가장 빠르다](https://i.imgur.com/AkluzNm.png)

> [!Note]
> AGPL 조건을 따를 수 없는 상업적 프로젝트에서는 상용 라이선스를 구매해야 한다. 프로젝트의 성격에 맞춰 라이선스 조건을 먼저 확인한다.

LLM과 RAG에 쓰는 방법은 [PyMuPDF for LLM&RAG](https://pymupdf.readthedocs.io/en/latest/rag.html) 문서와 [테디노트 PyMuPDF 개발자 라이브 미팅 유튜브](https://www.youtube.com/watch?v=VemLpb1UXRs&t=18s)를 참고한다. Markdown으로 변환하는 PyMuPDF4LLM은 [[2026-03-25-PyMuPDF4LLM-PDF-파서-분석|별도 글]]에서 분석했다.

### PyPDFium2

PyPDFium2는 PDFium을 감싼 라이브러리다. 사용법이 간단하고 허용적인 오픈소스 라이선스라 상업적 사용에 제약이 적다. 기본적인 텍스트 추출에 적합하며 이미지 추출 기능은 PyMuPDF보다 제한적이다.

## 선택 기준

1. 라이선스: 상용 프로젝트라면 가장 먼저 확인한다. AGPL을 받아들일 수 없으면 PyMuPDF의 상용 라이선스 비용을 계산하거나 PyPDFium2를 쓴다.
2. 표와 이미지: 문서 안의 표나 이미지를 활용해야 하면 PyMuPDF가 유리하다.
3. 텍스트 정확도: 다단 편집처럼 레이아웃이 복잡하면 읽기 순서가 섞일 수 있으므로, 실제 문서 몇 건으로 두 로더의 결과를 비교한다.
4. 처리 속도: 텍스트 추출만 보면 두 라이브러리의 차이가 작다. pypdf 프로젝트의 [벤치마크](https://github.com/py-pdf/benchmarks)(문서 15개, 2026년 12월 확인)에서 두 라이브러리 모두 평균 0.3초, 추출 품질 97%였다. 같은 표에서 pdfminer.six는 7.8초다.
5. 통합 용이성: 두 로더는 LangChain 인터페이스가 같아 클래스만 바꾸면 비교할 수 있다.

```python
from langchain_community.document_loaders import PyMuPDFLoader, PyPDFium2Loader

for loader_cls in (PyMuPDFLoader, PyPDFium2Loader):
    docs = loader_cls("sample.pdf").load()  # 페이지마다 Document 하나
    print(loader_cls.__name__, len(docs))
    print(docs[0].metadata)
    print(docs[0].page_content[:300])
```

`metadata`에 페이지 번호가 남으므로 답변에 출처를 표기할 때 쓸 수 있다.

> [!info] 2026년 12월 기준
>
> 두 로더가 들어 있는 `langchain-community`는 [유지보수가 종료](https://github.com/langchain-ai/langchain-community/issues/674)됐다. 새 프로젝트라면 `pymupdf`나 `pypdfium2`를 직접 호출해 Document로 감싸는 방법도 검토한다.

두 로더 모두 PDF에 들어 있는 텍스트를 꺼내는 방식이라 스캔 문서에는 OCR이 따로 필요하다. 표, 수식, 읽기 순서까지 구조화해야 한다면 [[PDF 파서 비교 분석 시리즈]]에서 다룬 레이아웃 분석 파서를 검토한다.

## 참고 자료

- [[문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용 연구]] - 더 자세한 PDF 처리 방법
- [[LayoutLM]] - 문서 레이아웃을 이해하는 모델
- [다양한 Python PDF 텍스트 추출 방법 비교](https://medium.com/social-impact-analytics/comparing-4-methods-for-pdf-text-extraction-in-python-fd34531034f)
- [LangChain PyMuPDF 사용 가이드](https://python.langchain.com/v0.1/docs/modules/data_connection/document_loaders/pdf/#using-pymupdf)
- [LangChain PyPDFium2Loader 문서](https://api.python.langchain.com/en/latest/_modules/langchain_community/document_loaders/pdf.html#PyPDFium2Loader)
- [PyPDF 비교 문서](https://pypdf.readthedocs.io/en/latest/meta/comparisons.html)
- [PyMuPDF 라이선스 정보](https://pymupdf.readthedocs.io/en/latest/about.html#license-and-copyright)
