---
title: PyMuPDF4LLM - 경량 GNN으로 GPU 없이 가장 빠른 PDF 파서
date: 2026-03-25
tags:
  - pdf-parser
  - document-ai
  - rag
  - pymupdf
  - ocr
  - markdown
draft: false
enableToc: true
description: "PyMuPDF4LLM v1.27.2.2의 구조를 분석하고 네 종류 문서(영문 논문, 한국어 보고서, PPT 슬라이드, Attention 논문)로 속도와 출력 품질을 시험한다. GPU 없이 페이지당 0.05~0.25초에 처리하지만 수식 LaTeX 변환과 제목 계층 구분은 하지 못한다."
summary: "PyMuPDF4LLM은 PDF 내부 텍스트 객체를 직접 읽고 경량 GNN으로 레이아웃을 분류하는 Markdown 변환기다. GPU 없이 페이지당 0.05~0.25초로 빠르지만 수식 LaTeX 변환, 제목 계층, 병합 셀을 지원하지 않는다. v1.27.2.2는 레이아웃 모듈의 비상업 라이선스를 따로 확인해야 한다."
published: 2026-03-25
modified: 2026-12-25
---
PyMuPDF4LLM은 텍스트 레이어가 있는 PDF를 GPU 없이 페이지당 0.05~0.25초에 Markdown으로 바꾼다. 보고서나 매뉴얼을 대량으로 색인할 때 맞고, 수식을 LaTeX로 받아야 하거나 병합 셀이 많은 표, 스캔 문서가 중심이면 다른 파서를 써야 한다. v1.27.2.2를 네 종류 문서로 시험한 결과와 내부 구조를 정리한다.

## 적합한 용도

| 사용처 | 적합도 | 이유 |
|---|---|---|
| 대량 PDF 배치 처리 | 매우 적합 | 측정한 구조화 파서 중 가장 빠름 |
| 텍스트 기반 PDF (보고서, 매뉴얼) | 매우 적합 | 텍스트를 직접 추출하므로 OCR 불필요 |
| RAG 파이프라인 전처리 | 적합 | 빠른 색인. 제목 계층은 후처리 필요 |
| 복잡한 레이아웃 (잡지, 연차보고서) | 보통 | 기본적인 다단 감지는 가능 |
| 학술 논문 (수식 포함) | 제한적 | 수식 LaTeX 미지원 |
| 스캔 문서 | 제한적 | 별도 OCR 엔진 필요 |

상용 제품에 넣기 전에 라이선스를 두 개 확인해야 한다. 본체는 AGPL-3.0 또는 Artifex 상용 라이선스지만, v1.27.2.2가 필수로 설치하는 [pymupdf-layout](https://pypi.org/project/pymupdf-layout/1.27.2.2/)은 PolyForm Noncommercial 또는 상용 라이선스다. AGPL 조건을 지키더라도 레이아웃 모듈을 상업적으로 쓰려면 상용 라이선스가 필요하다. 2026년 12월 기준으로는 두 패키지가 [PyMuPDF 2.x](https://pypi.org/project/pymupdf/2.3/)에 합쳐졌고, 2.3의 라이선스는 AGPL-3.0 또는 상용으로 표시되어 있다.

## 기본 정보

| 항목 | 내용 |
|---|---|
| 개발사 | Artifex Software (MuPDF 개발사) |
| GitHub | [pymupdf/pymupdf4llm](https://github.com/pymupdf/pymupdf4llm) |
| 분석 버전 | v1.27.2.2 (2026-03-20) |
| 라이선스 | AGPL-3.0 또는 상용. pymupdf-layout은 PolyForm Noncommercial 또는 상용 |
| GitHub Stars | ~1,465 (PyMuPDF 본체: ~9,300, 2026년 3월) |
| Python | 3.10+ |
| GPU | 불필요 (ONNX Runtime CPU 추론) |
| 모델 | pymupdf-layout에 내장, 별도 다운로드 없음 |
| 설치 크기 | ~84KB (pymupdf4llm) + PyMuPDF + pymupdf-layout |

## 구조: 경량 GNN과 규칙 기반 추출

[[MinerU - PDF Parser|MinerU]]나 Docling은 페이지를 이미지로 렌더링해 YOLO나 Transformer로 레이아웃을 찾는다. PyMuPDF4LLM은 PDF에 들어 있는 텍스트 객체, 폰트, 좌표를 직접 읽고 레이아웃 분류에만 작은 GNN(Graph Neural Network)을 쓴다. 무거운 이미지 추론이 없어서 빠르다.

### 패키지 관계

```
MuPDF (C 라이브러리, Artifex)
  └── PyMuPDF (Python 바인딩)
       ├── pymupdf-layout (레이아웃 분석 모듈)
       └── PyMuPDF4LLM (LLM/RAG용 Markdown 변환)
```

- MuPDF: Artifex Software가 C로 개발한 PDF/XPS 렌더링 엔진
- PyMuPDF (`fitz`): MuPDF의 Python 바인딩. PDF 읽기, 쓰기, 렌더링
- pymupdf-layout: 레이아웃 분석 모듈 (다단 감지, 읽기 순서)
- PyMuPDF4LLM: 위 라이브러리로 LLM/RAG용 Markdown 생성

### 요소별 처리 방식

| 요소 | 방식 | 구분 |
|---|---|---|
| 텍스트 | PDF 텍스트 객체에서 직접 추출 | 규칙 |
| 레이아웃 | 텍스트 박스를 노드, 공간 관계를 엣지로 둔 GNN이 제목, 단락, 표, 그림을 분류. ONNX Runtime CPU 추론 | 모델 |
| 다단 | GNN 레이아웃 분석 + XY-Cut 알고리즘 | 모델 + 규칙 |
| 제목 | GNN이 `title`로 분류하면 `#`, `section-header`로 분류하면 `##` | 모델 + 고정 매핑 |
| 테이블 | 선(line) 객체와 텍스트 좌표로 구조 추론 | 규칙 |
| 이미지 | GNN이 찾은 그림 영역을 저장하거나 생략 | 모델 + 설정 |

개발사는 이 구조를 "Heuristics do the heavy lifting upfront, so the model doesn't have to"라고 [설명한다](https://artifex.com/blog/pymupdf-layout-10-faster-pdf-parsing-without-gpus). 휴리스틱으로 특성을 먼저 뽑고 GNN은 패턴 분류만 맡는다.

### 처리 순서

```mermaid
flowchart TB
    A["PDF 열기"] --> B{"페이지에<br/>OCR 필요"}
    B -->|예| C["OCR 실행"]
    B -->|아니요| D["텍스트 객체 추출"]
    C --> E["GNN 레이아웃 분류<br/>읽기 순서 결정"]
    D --> E
    E --> F["표 구조 추론<br/>그림 영역 처리"]
    F --> G["Markdown / JSON / 텍스트"]
```

OCR 여부는 페이지마다 따로 판단하므로 스캔 페이지가 섞인 PDF도 텍스트 페이지는 빠르게 지나간다. 문서를 열 때 성능을 위해 PDF 구조 태그(StructTreeRoot)를 지우므로 Tagged PDF의 구조 정보는 쓰지 않는다.

### OCR 모드

| 모드 | 설명 |
|---|---|
| `SELECT_REMOVING_OLD` | (기본값) 필요한 페이지만 OCR, 기존 OCR 텍스트 제거 |
| `SELECT_PRESERVING_OLD` | 필요한 페이지만 OCR, 기존 OCR 텍스트 보존 |
| `ALWAYS_REMOVING_OLD` | 모든 페이지 OCR, 기존 OCR 텍스트 제거 |
| `ALWAYS_PRESERVING_OLD` | 모든 페이지 OCR, 기존 OCR 텍스트 보존 |
| `NEVER` | OCR 사용 안 함 |

Tesseract, PaddleOCR, RapidOCR을 지원하고 설치된 엔진을 자동으로 고른다. 엔진이 하나도 없으면 경고만 출력하고 OCR 없이 진행하므로, 스캔 문서에서 빈 결과가 나오면 엔진 설치부터 확인한다.

## 설치 및 사용법

```bash
uv venv pymupdf-env --python 3.12
source pymupdf-env/bin/activate
uv pip install pymupdf4llm
```

레이아웃 모듈은 함께 설치된다. OCR은 Tesseract나 RapidOCR을 따로 설치해야 동작한다.

```python
import pymupdf4llm

# 기본 사용
md = pymupdf4llm.to_markdown("input.pdf")

# 이미지 추출 포함
md = pymupdf4llm.to_markdown("input.pdf", write_images=True, image_path="./images")

# 페이지별 청크
chunks = pymupdf4llm.to_markdown("input.pdf", page_chunks=True)

# JSON 출력
data = pymupdf4llm.to_json("input.pdf")

# OCR 강제 적용
md = pymupdf4llm.to_markdown("input.pdf", force_ocr=True, ocr_language="kor")
```

### 주요 파라미터

| 파라미터 | 기본값 | 설명 |
|---|---|---|
| `write_images` | False | 이미지를 파일로 저장 |
| `embed_images` | False | 이미지를 base64로 인라인 삽입 |
| `page_chunks` | False | 페이지별로 분리된 청크 반환 |
| `force_ocr` | False | 모든 페이지에 OCR 강제 적용 |
| `ocr_language` | "eng" | OCR 언어 |
| `dpi` | 150 | 이미지 추출 해상도 |
| `ocr_dpi` | 300 | OCR용 렌더링 해상도 |
| `pages` | None | 특정 페이지만 처리 |
| `show_progress` | False | 진행 표시 |
| `header` / `footer` | True | 헤더/푸터 포함 여부 |

### LangChain / LlamaIndex 연동

LlamaIndex용 `LlamaMarkdownReader`는 pymupdf4llm에 들어 있다. LangChain의 `PyMuPDFLoader`는 PyMuPDF 텍스트 추출을 쓰는 로더라서 이 글에서 다룬 Markdown 변환 결과와 다르다.

```python
# LlamaIndex
from pymupdf4llm import LlamaMarkdownReader
reader = LlamaMarkdownReader()
documents = reader.load_data("input.pdf")

# LangChain
from langchain_community.document_loaders import PyMuPDFLoader
loader = PyMuPDFLoader("input.pdf")
docs = loader.load()
```

출력은 `to_markdown()`(Markdown 문자열 또는 페이지별 청크 리스트), `to_json()`(레이아웃 정보 포함), `to_text()`(tabulate 형식 테이블을 넣은 텍스트) 세 가지다.

## 속도: 80페이지 보고서 약 5초

Apple Silicon Mac에서 Python 3.12, CPU만으로 측정했다.

| 문서 | 페이지 | default | with_images | page_chunks | 페이지당 |
|---|---|---|---|---|---|
| 영문 학술 논문 (18p) | 18 | 4.48초 | 4.49초 | 4.78초 | 0.25초 |
| 한국어 보고서 (80p) | 80 | 4.94초 | 5.18초 | 4.49초 | 0.06초 |
| PPT 슬라이드 (70p) | 70 | 3.58초 | 4.29초 | 3.36초 | 0.05초 |
| Attention 논문 (15p) | 15 | 1.81초 | 1.94초 | 1.67초 | 0.12초 |

네 문서를 세 설정으로 돌린 12회 합계가 약 45초다. [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU]]가 MPS로 18페이지 영문 논문 한 편을 처리하는 데 걸린 1분 50초보다 짧다. arXiv 논문 92편으로 잰 평균은 1.9초/문서, Edit Similarity는 73.4%였다([[2026-03-26-PDF-파서-5종-비교-분석|5종 비교]]).

## 요소별 출력 품질

| 문서 | 제목 | 테이블 | 이미지 | 문자수 |
|---|---|---|---|---|
| 영문 학술 논문 | 24 (H2 위주) | 15 | 16 (with_images) | 72,125 |
| 한국어 보고서 | 93 | 41 | 5 (with_images) | 129,788 |
| PPT 슬라이드 | 83 | 0 | 92 (with_images) | 39,798 |
| Attention 논문 | 27 (H2 위주) | 8 | 12 (with_images) | 42,272 |

위 숫자는 추출된 개수이며 정확도와는 다르다. 아래 예시는 Attention Is All You Need 논문의 출력이다. 다른 파서의 같은 부분은 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에서 볼 수 있다.

### 제목: 하위 절까지 모두 H2

![원본 PDF 1페이지](https://i.imgur.com/yGlyfRM.png)

```markdown
# **Attention Is All You Need**
## **Abstract**
## **1 Introduction**
## **3 Model Architecture**
## **3.1 Encoder and Decoder Stacks**
## **3.2.1 Scaled Dot-Product Attention**
```

문서 제목만 `#`(H1)이고 `3.2.1` 같은 하위 절도 `##`(H2)다. v1.27.2.2의 레이아웃 모드에는 절 제목 분류가 `section-header` 하나뿐이라 깊이를 나눌 수 없다. 계층이 필요하면 절 번호로 레벨을 다시 매긴다.

### 테이블: Markdown pipe, 병합 셀 미지원

![원본 Table 1 (6페이지)](https://i.imgur.com/6G5zOeN.png)

```markdown
|Layer Type|Complexity per Layer|Sequential|Maximum Path Length|
|---|---|---|---|
|||Operations||
|Self-Attention|_O_(_n_2 _· d_)|_O_(1)|_O_(1)|
```

순수 Markdown이라 rowspan/colspan을 표현하지 못하고, 병합 셀은 빈 셀이나 중복 텍스트가 된다. 위 예시에서도 두 줄짜리 열 제목이 두 행으로 갈라졌고 `n²`의 위첨자가 `_n_2`로 풀렸다.

### 수식: LaTeX 변환 없음

![원본 수식 페이지 (4페이지)](https://i.imgur.com/1u67v7H.png)

```
**==> picture [286 x 26] intentionally omitted <==**
```

디스플레이 수식 영역은 그림과 같은 방식으로 처리되어 기본 설정에서 빠지고, 인라인 수식은 텍스트로 풀린다. 아래 두 출력은 서로 다른 논문에서 가져온 형식 예시다.

```
# MinerU 출력 (LaTeX):
$$( \mathcal V _ { j } , \mathcal E _ { j } ) = R ( d _ { j } ^ { \mathrm { c h u n k } } )$$

# PyMuPDF4LLM 출력 (텍스트):
_O_(_n_2 _· d_)
divide each by √dk, and apply a softmax function
```

### 이미지: 기본은 생략, 설정 시 저장

기본 설정에서는 `==> picture [W x H] intentionally omitted <==`만 남긴다. `write_images=True`로 바꾸면 그림 영역을 렌더링해 파일로 저장한다. 해상도는 `dpi`(기본 150)가 정하므로 작은 글자가 든 그림이면 값을 올린다. PPT 슬라이드에서는 다이어그램과 아이콘이 나뉘어 92개가 추출됐다.

그림 영역에 텍스트 객체가 있으면 그 글자를 따로 적어 준다. 발표 자료의 다이어그램 라벨을 검색해야 할 때 쓸모가 있다.

```markdown
**==> picture [849 x 287] intentionally omitted <==**
**----- Start of picture text -----**
Translation
The      protests  escalated    over         the      weekend
...
**----- End of picture text -----**
```

### 한국어: 텍스트 PDF는 OCR 없이 추출

```markdown
## < 요 약 문 >
|사업명|사업명|...|KISTEP 일반사업|...|
```

80페이지 한국어 보고서에서 한글 텍스트와 테이블 구조가 정상으로 나왔다. 스캔 문서라면 Tesseract에 `ocr_language="kor"`를 지정해야 한다.

## MinerU와의 비교

비교 대상은 [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU 2.7.6]]의 pipeline 백엔드다.

| 항목 | PyMuPDF4LLM | MinerU |
|---|---|---|
| 속도 (18p 논문) | 4.5초 | 1분 50초 (MPS) |
| 수식 LaTeX | 없음 | 있음 (UniMERNet) |
| 테이블 형식 | Markdown pipe | HTML (rowspan/colspan) |
| 제목 레벨 | 문서 제목 외 전부 H2 | 전부 H1 |
| OCR | 별도 설치한 엔진 사용 | PytorchPaddleOCR (109언어) |
| GPU | 불필요 | 선택 (MPS/CUDA) |
| 추가 모델 다운로드 | 없음 (패키지에 내장) | ~2GB |
| 라이선스 | AGPL-3.0 + 레이아웃 모듈 비상업 | AGPL-3.0 (2.7.6 기준) |

수식, 병합 셀, 스캔 OCR 가운데 하나라도 필수면 MinerU나 Docling 같은 ML 기반 파서를 쓰고, 셋 다 필요 없으면 PyMuPDF4LLM으로 충분하다.

## 참고

- [PyMuPDF4LLM GitHub](https://github.com/pymupdf/pymupdf4llm)
- [PyMuPDF 공식 문서](https://pymupdf.readthedocs.io/)
- [Artifex Software](https://artifex.com/)
- [[MinerU - PDF Parser]] - MinerU 1.x 분석
- [[2026-03-23-MinerU-2x-파이프라인-분석]] - MinerU 2.x 파이프라인 분석
