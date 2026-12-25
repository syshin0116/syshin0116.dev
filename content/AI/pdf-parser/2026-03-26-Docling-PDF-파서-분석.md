---
title: Docling - IBM의 MIT 라이선스 문서 파서, 가성비 최강
date: 2026-03-26
tags:
  - pdf-parser
  - document-ai
  - rag
  - docling
  - ibm
  - layout-analysis
  - ocr
draft: false
enableToc: true
description: "IBM Research가 개발한 MIT 라이선스 문서 파서 Docling v2.81.0의 구조를 분석하고 READoc 논문 92편으로 성능을 측정한다. CPU만으로 문서당 3.4초에 74.3% Edit Similarity를 냈다."
summary: "Docling은 MIT 라이선스의 문서 변환 프레임워크다. arXiv 논문 92편을 CPU로 모두 처리해 3.4초/문서, 74.3% Edit Similarity를 냈다. 수식 LaTeX 변환과 이미지 추출은 기본으로 꺼져 있고 제목은 전부 H2로 출력된다."
published: 2026-03-26
modified: 2026-12-25
---
Docling은 상용 서비스에서 텍스트 PDF를 구조화할 때 먼저 검토할 만한 파서다. MIT 라이선스이고, arXiv 논문 92편을 CPU만으로 모두 처리하면서 문서당 3.4초, Edit Similarity 74.3%를 냈다. 수식 LaTeX 변환은 기본으로 꺼져 있고 제목 레벨을 구분하지 못하므로, 수식이나 스캔 문서가 중심이면 옵션을 켜거나 다른 파서를 골라야 한다. v2.81.0의 구조와 측정 결과를 정리한다.

## 적합한 용도

| 사용처 | 적합도 | 이유 |
|---|---|---|
| 상용 RAG 프로젝트 | 매우 적합 | MIT 라이선스, 92편 모두 처리, CPU로 3.4초/문서 |
| 여러 형식의 문서 처리 | 매우 적합 | PDF, DOCX, PPTX, HTML을 같은 문서 모델로 변환 |
| 엔터프라이즈 문서 파이프라인 | 매우 적합 | 배치 API, 로컬 실행 |
| 학술 논문 (수식 중심) | 보통 | 수식 변환 옵션을 따로 켜야 함 |
| 스캔 문서 OCR | 보통 | [[2026-03-26-OmniDocBench-파싱-성능-비교\|이미지 입력 측정]]에서 세 파서 중 최하위 |

## 기본 정보

| 항목 | 내용 |
|---|---|
| 개발사 | IBM Research / docling-project |
| GitHub | [docling-project/docling](https://github.com/docling-project/docling) |
| 분석 버전 | v2.81.0 (2026-03-20) |
| 라이선스 | MIT |
| Python | 3.10+ |
| GPU | 선택 (CPU만으로 동작) |
| 모델 크기 | ~500MB (Heron + TableFormer) |

측정에 쓴 버전 기준으로 [[MinerU - PDF Parser|MinerU]]는 AGPL, Marker는 GPL이어서 상용 배포 조건이 까다롭다. 두 파서의 라이선스는 이후 바뀌었으며 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에 정리했다.

## 내부 파이프라인

```mermaid
flowchart TB
    A["입력 문서"] --> B{"PDF·이미지"}
    B -->|아니요| G["DoclingDocument"]
    B -->|예| C["Heron 레이아웃 감지"]
    C --> D["TableFormer<br/>테이블 구조 인식"]
    C --> E["OCR<br/>필요한 영역만"]
    C --> F["수식 LaTeX 변환<br/>옵션, 기본 꺼짐"]
    D --> G
    E --> G
    F --> G
    G --> H["Markdown / JSON /<br/>HTML / DocTags"]
```

어떤 형식이 들어와도 중간 결과가 DoclingDocument 하나로 모인다. 청킹이나 메타데이터 처리를 이 객체에 맞춰 두면 입력 형식이 늘어도 뒤쪽 코드를 바꾸지 않아도 된다.

### 구성 모델

| 모델 | 역할 | 아키텍처 | 라이선스 |
|---|---|---|---|
| Heron | 레이아웃 감지 | RT-DETRv2 | Apache 2.0 |
| TableFormer | 테이블 구조 인식 | Transformer | Apache 2.0 |
| EasyOCR | 텍스트 인식 (선택 엔진) | CRAFT + CRNN | Apache 2.0 |
| Granite-Docling-258M | 페이지 전체를 읽는 VLM (옵션) | SigLIP2 + Granite 165M | Apache 2.0 |

Heron은 Docling 1.x의 DocLayNet 기반 모델을 잇는 레이아웃 모델로, [v2.50.0](https://github.com/docling-project/docling/releases/tag/v2.50.0)(2025-09-03)부터 기본값이다. [기술 보고서](https://arxiv.org/abs/2509.11720)는 새 모델들의 mAP가 이전 기준 모델보다 20.6~23.9% 높다고 밝힌다.

OCR 엔진은 자동으로 선택된다. v2.81.0은 [macOS에서 ocrmac, 그다음 RapidOCR, EasyOCR 순서](https://github.com/docling-project/docling/blob/v2.81.0/docling/models/stages/ocr/auto_ocr_model.py)로 설치 여부를 확인한다. 개발 환경과 서버의 OS가 다르면 OCR 결과도 달라지므로 운영에서는 엔진을 명시하는 편이 안전하다.

### Granite-Docling과 DocTags

Granite-Docling-258M은 여러 모델 대신 VLM 하나로 페이지를 읽는 별도 파이프라인이다. 2025년 3월에 나온 실험 모델 SmolDocling의 후속으로 [2025년 9월 공개됐다](https://huggingface.co/ibm-granite/granite-docling-258M). 모델 카드의 전신인 [SmolDocling 카드](https://huggingface.co/docling-project/SmolDocling-256M-preview)는 A100 GPU에서 평균 0.35초/페이지라고 적고 있다. 이 글의 측정에는 쓰지 않았다.

DocTags는 이 모델이 출력하는 마크업 형식이다. 텍스트, 테이블, 수식, 이미지를 위치 정보와 함께 표현한다.

### 입력과 출력 형식

- 문서: PDF, DOCX, PPTX, XLSX
- 웹: HTML, XHTML
- 이미지: PNG, JPG, TIFF, BMP
- 오디오: WAV, MP3
- 비디오: MP4, AVI, MOV (음성을 텍스트로 변환하는 ASR 경로로 처리)
- 출력: Markdown, JSON(DoclingDocument dict), DocTags, HTML, 텍스트

## 설치 및 사용법

```bash
uv venv docling-env --python 3.12
source docling-env/bin/activate
uv pip install docling
```

### Python API

```python
from docling.document_converter import DocumentConverter

# 기본 사용
converter = DocumentConverter()
result = converter.convert("input.pdf")

# Markdown 출력
md = result.document.export_to_markdown()

# JSON 출력
doc_dict = result.document.export_to_dict()

# 여러 문서 배치 처리
results = converter.convert_all(["doc1.pdf", "doc2.pdf", "doc3.docx"])
```

### 수식 변환과 이미지 추출 켜기

두 기능은 기본값이 꺼짐이다. [수식 변환 옵션](https://docling-project.github.io/docling/usage/enrichments/)은 별도 모델을 실행하므로 처리 시간이 늘어난다.

```python
from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
from docling.document_converter import DocumentConverter, PdfFormatOption

options = PdfPipelineOptions()
options.do_formula_enrichment = True
options.generate_picture_images = True

converter = DocumentConverter(
    format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)}
)
```

### CLI

```bash
docling input.pdf --output output/
docling input.pdf --format markdown
```

### LangChain / LlamaIndex 연동

```python
# LangChain
from langchain_docling import DoclingLoader
loader = DoclingLoader(file_path="input.pdf")
docs = loader.load()

# LlamaIndex
from llama_index.readers.docling import DoclingReader
reader = DoclingReader()
docs = reader.load_data(file_path="input.pdf")
```

[[2026-03-22-RAG-Anything-파헤치기|RAG-Anything]]에도 `DoclingParser`가 대안 파서로 들어 있다(`parser.py:1355`).

## 파싱 결과 예시 (Attention Is All You Need)

기본 설정으로 변환한 결과다. 같은 부분의 다른 파서 출력은 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에 있다.

### 제목: 전부 H2

![원본 PDF 1페이지](https://i.imgur.com/yGlyfRM.png)

```markdown
## Attention Is All You Need
## Abstract
## 3 Model Architecture
## 3.1 Encoder and Decoder Stacks
## Scaled Dot-Product Attention
```

3장과 3.1절이 모두 `##`(H2)라 계층을 알 수 없다.

### 테이블: 셀 구분은 정확, 위첨자 손실

![원본 Table 1](https://i.imgur.com/6G5zOeN.png)

```markdown
| Layer Type | Complexity per Layer | Sequential Operations | Maximum Path Length |
|---|---|---|---|
| Self-Attention | O ( n 2 · d ) | O (1) | O (1) |
```

행과 열은 원본과 같지만 `n²`이 `n 2`가 됐다.

### 수식: 기본 설정에서 자리표시자만 출력

![원본 수식](https://i.imgur.com/1u67v7H.png)

```html
<!-- formula-not-decoded -->
```

수식 영역은 찾았지만 변환 옵션이 꺼져 있어 주석만 남았다. RAG 색인에서는 수식이 통째로 빠지므로 논문을 다룬다면 옵션을 켜야 한다. 본문 속 인라인 수식도 `\(k\)`가 `k`로 풀린다.

### 이미지: 기본 Markdown에 미포함

그림은 기본 Markdown에 들어가지 않는다. 앞의 `generate_picture_images`를 켜야 저장할 수 있다.

### 문단

```markdown
## Math That Matters:

Enhancing Academic Mathematics' Impact on Society
Plenary address to 2019 ICAPTA Conference, Abuja Nigeria

## 1 Introduction

## 1.1 A Richer Picture of Academic Mathematics
```

READoc 논문의 출력 일부다. 문단 구분은 정확하지만 1장과 1.1절이 같은 레벨이다.

## READoc 벤치마크 결과

READoc의 arXiv 논문 100편을 뽑았고, 8편은 arXiv에서 PDF를 받지 못해 92편을 실행했다. Docling v2.81.0, Python 3.12, CPU 환경이며 워밍업 뒤 3회 반복했다.

| 메트릭 | 값 |
|---|---|
| Edit Similarity (실행한 92편) | 74.3% |
| Edit Similarity (받지 못한 8편을 0%로 계산) | 68.3% |
| Median | 77.9% |
| 처리 시간 | 3.37초/문서 (문서별 중앙값의 평균) |
| 처리 성공 | 92/92 |

| 파서 | 처리 성공 | Edit Similarity (성공분) | 속도 | 라이선스 (측정 버전) |
|---|---|---|---|---|
| MinerU 2.7.6 (MPS) | 92/92 | 77.2% | 69초 | AGPL-3.0 |
| **Docling 2.81.0** | 92/92 | 74.3% | 3.4초 | MIT |
| PyMuPDF4LLM 1.27.2.2 | 92/92 | 73.4% | 1.9초 | AGPL-3.0 + 레이아웃 모듈 별도 |
| LiteParse 1.3.0 | 92/92 | 50.7% | 0.1초 | Apache 2.0 |

MinerU보다 2.9%p 낮고 약 20배 빠르다. PyMuPDF4LLM은 1.8배쯤 빠르고 점수 차이도 0.9%p뿐이지만 라이선스 조건이 다르다. 품질 차이가 작은 구간이므로 텍스트 PDF에서는 라이선스와 필요한 출력 기능이 선택을 좌우한다.

Edit Similarity는 전체 텍스트의 유사도라 테이블이나 수식 품질을 따로 보여 주지 않는다. 요소별 점수는 이미지 입력으로 잰 [[2026-03-26-OmniDocBench-파싱-성능-비교|OmniDocBench 결과]]에 있다.

## 도입 전에 확인할 점

- 수식: 변환 옵션을 켠 품질은 이 글에서 재지 않았다.
- 제목 계층: 절 번호로 레벨을 다시 매기는 후처리가 필요하다.
- OCR: 엔진에 따라 결과가 달라진다. 한국어 스캔 문서의 정확도는 확인하지 못했다.
- 첫 실행: 모델 다운로드와 초기화 시간이 더 걸린다. 컨테이너 이미지에 모델을 미리 넣어 두면 줄일 수 있다.

## 참고

- [Docling GitHub](https://github.com/docling-project/docling)
- [Docling 공식 문서](https://docling.io/)
- [Granite-Docling-258M (HuggingFace)](https://huggingface.co/ibm-granite/granite-docling-258M)
- [Heron Layout Model](https://huggingface.co/docling-project/docling-layout-heron)
- [[2026-03-23-MinerU-2x-파이프라인-분석]] - MinerU 2.x 분석
- [[2026-03-25-PyMuPDF4LLM-PDF-파서-분석]] - PyMuPDF4LLM 분석
- [[2026-03-26-LiteParse-PDF-파서-분석]] - LiteParse 분석
