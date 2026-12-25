---
title: OpenDataLoader PDF v2 - Java 기반 Apache 2.0 PDF 파서
date: 2026-03-27
tags:
  - pdf-parser
  - document-ai
  - rag
  - opendataloader
  - java
  - apache-license
draft: false
enableToc: true
description: "한컴이 개발한 Apache 2.0 PDF 파서 OpenDataLoader PDF v2.1.1을 Local 모드로 측정한다. READoc 논문에서 72.6% Edit Similarity, 문서당 약 3초를 냈지만 테이블 구조와 수식 LaTeX는 보존하지 못했다."
summary: "OpenDataLoader PDF v2는 한컴이 개발한 Java 기반 Apache 2.0 파서다. Local 모드로 READoc 92편 중 91편을 처리해 72.6%, 약 3초/문서를 기록했다. 이미지는 기본으로 추출하지만 테이블 구조와 LaTeX 수식이 필요하면 Hybrid 모드를 시험해야 한다."
published: 2026-03-27
modified: 2026-12-25
---
OpenDataLoader PDF v2는 Apache 2.0 라이선스로 이미지 추출까지 기본 제공하는 Java 기반 파서다. Local 모드로 READoc 논문을 처리했을 때 Edit Similarity 72.6%, 문서당 약 3초로 Docling(74.3%, 3.4초)과 비슷했다. 다만 예시 논문의 테이블이 일반 텍스트로 풀리고 수식은 LaTeX로 바뀌지 않았으므로, 표가 많은 문서라면 AI 백엔드를 붙이는 Hybrid 모드를 따로 시험해야 한다. v2.1.1을 기준으로 정리한다.

## 적합한 용도 (Local 모드)

| 사용처 | 적합도 | 이유 |
|---|---|---|
| Apache 2.0 필수 + 이미지 추출 | 적합 | 별도 설정 없이 이미지를 파일로 저장 |
| 보안 문서 처리 | 적합 | 개인정보 마스킹, 숨은 텍스트 필터 |
| 테이블 중심 문서 | 제한적 | 테이블 구조 손실 |
| 수식 많은 학술 논문 | 부적합 | LaTeX 미지원 |

Java 11 이상이 필요하므로 Python이나 Node.js만 있는 컨테이너에는 JRE를 추가해야 한다.

## 기본 정보

| 항목 | 내용 |
|---|---|
| 개발사 | Hancom (한컴), 한글(HWP) 개발사 |
| GitHub | [opendataloader-project/opendataloader-pdf](https://github.com/opendataloader-project/opendataloader-pdf) |
| GitHub Stars | ~9,600 (2026년 3월) |
| 분석 버전 | v2.1.1 (2026-03-26) |
| 라이선스 | Apache 2.0 (v2.0부터, 이전 MPL 2.0) |
| 런타임 | Java 11+ (JAR 번들) + Python/Node.js/Maven wrapper |
| GPU | Local 모드 불필요, Hybrid 모드 선택 |
| PyPI | `pip install opendataloader-pdf` |

### Local 모드와 Hybrid 모드

| 모드 | 방식 | 테이블 점수 | 속도 | 수식 LaTeX |
|---|---|---|---|---|
| Local (기본) | PDF 내부 구조 직접 추출 | 0.49 | 0.05초/페이지 | 미지원 |
| Hybrid | 복잡한 페이지만 AI 백엔드(Docling)로 전달 | 0.93 | 0.43초/페이지 | [옵션으로 지원](https://github.com/opendataloader-project/opendataloader-pdf/tree/v2.1.1#formula-extraction-latex) |

점수와 속도는 개발팀이 [v2.1.1 README](https://github.com/opendataloader-project/opendataloader-pdf/tree/v2.1.1)에 공개한 값이다. 이 글의 측정은 Local 모드만 사용했다. Hybrid 모드는 `opendataloader-pdf-hybrid` 서버를 따로 실행해야 하며 시험하지 않았다.

### 다른 파서와 구분되는 기능

- XY-Cut++: 읽기 순서 알고리즘
- 바운딩 박스: JSON 출력의 모든 요소에 `[left, bottom, right, top]` 좌표 제공
- 프롬프트 인젝션 필터: 숨겨진 텍스트, 투명 폰트, 페이지 밖 콘텐츠를 기본으로 제거
- 개인정보 마스킹: `--sanitize` 옵션 (이메일, 전화번호, IP, 신용카드, URL)
- Tagged PDF: PDF 구조 태그 읽기
- MCP 서버: v2.1.1에서 추가

외부에서 받은 PDF를 LLM에 넣는 RAG라면 인젝션 필터가 유용하다. 사람 눈에 보이지 않는 지시문이 색인에 들어가는 것을 파싱 단계에서 줄여 준다. 보이는 본문에 적힌 지시문은 이 필터로 막을 수 없다.

## 설치 및 사용법

```bash
# Java 필요
brew install openjdk  # macOS

# Python 패키지 설치 (JAR 번들 포함)
uv pip install opendataloader-pdf
```

### Python API

```python
from opendataloader_pdf import convert

# 기본 변환 (Markdown)
convert(input_path="input.pdf", output_dir="./output", format="markdown")

# JSON + Markdown
convert(input_path="input.pdf", output_dir="./output", format="json,markdown")

# 옵션
convert(
    input_path="input.pdf",
    output_dir="./output",
    format="markdown",
    reading_order="xycut",      # XY-Cut++ 읽기 순서
    table_method="cluster",     # 테이블 감지 방식
    image_output="embedded",    # 이미지 추출
    quiet=True,
)
```

### 주요 옵션

| 파라미터 | 설명 |
|---|---|
| `format` | `json`, `text`, `html`, `markdown`, `markdown-with-images` |
| `table_method` | `default` (border), `cluster` (border+cluster) |
| `reading_order` | `off`, `xycut` |
| `image_output` | 이미지 추출 설정 |
| `sanitize` | 개인정보 마스킹 (이메일, 전화번호, IP 등) |
| `content_safety_off` | hidden-text, off-page, tiny 등 안전 필터 |

## 파싱 결과 예시 (Attention Is All You Need)

Local 모드의 출력이다. 다른 파서의 같은 부분은 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에서 볼 수 있다.

### 제목: H4와 H6 사용

![원본 PDF 1페이지](https://i.imgur.com/yGlyfRM.png)

```markdown
# arXiv:1706.03762v7[cs.CL]2 Aug 2023
#### Attention Is All You Need
###### Abstract
###### 1 Introduction
###### 2 Background
###### 3 Model Architecture
```

논문 여백의 arXiv 표기가 H1이 되고 실제 제목은 H4, 절은 H6이 됐다. 3.1이나 3.2.1 같은 하위 절도 H6이라 절 사이의 계층은 구분되지 않는다. H1이나 H2를 기준으로 문서를 나누는 청킹 코드는 이 출력에서 동작하지 않는다.

### 테이블: 구조 손실

![원본 Table 1](https://i.imgur.com/6G5zOeN.png)

```
Layer Type Complexity per Layer Sequential Maximum Path Length

Operations Self-Attention O(n2 · d) O(1) O(1) Recurrent O(n · d2) O(n) O(n)
Convolutional O(k · n · d2) O(1) O(logk(n)) Self-Attention (restricted) O(r · n · d) O(1) O(n/r)
```

테이블 구문 없이 셀 텍스트가 한 줄로 이어졌다. 어느 값이 어느 열인지 알 수 없어서 표 내용을 묻는 RAG 질문에 쓰기 어렵다. 이 표에는 세로선이 없다. 기본 테이블 감지는 테두리를 기준으로 하므로, 선이 적은 표가 많다면 `table_method`의 `default`와 `cluster` 결과를 비교해 보고 정한다.

### 수식: 텍스트로 추출

![원본 수식](https://i.imgur.com/1u67v7H.png)

```
QKT √dk
Attention(Q,K,V ) = softmax(         )V (1)
```

### 이미지: 기본으로 추출

```markdown
![image 1](04_complex_layout_images/imageFile1.png)
Figure 1: The Transformer - model architecture.
```

이미지를 파일로 저장하고 Markdown에 참조를 넣는다. MinerU, Marker와 비슷한 방식이다.

## READoc 벤치마크 결과

READoc arXiv 논문 100편을 뽑아 PDF를 받을 수 있던 92편을 Local 모드로 처리했다.

| 메트릭 | 값 |
|---|---|
| Edit Similarity (성공분) | 72.6% |
| Edit Similarity (100편 기준, 실패와 미수신은 0%) | 66.1% |
| Median | 75.9% |
| 처리 성공 | 91/92 |
| 속도 (중앙값) | ~3초/문서 |

| 파서 | 처리 성공 | Edit Similarity (성공분) | 속도 | 라이선스 (측정 버전) |
|---|---|---|---|---|
| Marker 1.10.1 | 34/92 | 80.6% | 237초 | GPL-3.0 + 모델 가중치 별도 |
| MinerU 2.7.6 | 92/92 | 77.2% | 69초 | AGPL-3.0 |
| Docling 2.81.0 | 92/92 | 74.3% | 3.4초 | MIT |
| PyMuPDF4LLM 1.27.2.2 | 92/92 | 73.4% | 1.9초 | AGPL-3.0 + 레이아웃 모듈 별도 |
| **OpenDataLoader 2.1.1** | 91/92 | 72.6% | ~3초 | Apache 2.0 |
| LiteParse 1.3.0 | 92/92 | 50.7% | 0.1초 | Apache 2.0 |

Docling, PyMuPDF4LLM과의 점수 차이는 2%p 안쪽이다. 전체 텍스트 유사도라서 앞에서 본 테이블 손실은 점수에 크게 드러나지 않는다. 일부 문서에서는 긴 제목 체인을 재귀로 처리하다 Java StackOverflowError가 났으므로 배치 작업에는 실패 처리와 대체 파서가 필요하다.

## 개발팀의 공식 벤치마크 (opendataloader-bench, 200문서)

| 파서 | Overall | 읽기 순서 | 테이블 | 제목 | 속도 |
|---|---|---|---|---|---|
| OpenDataLoader hybrid | **0.90** | **0.94** | **0.93** | 0.83 | 0.43초/페이지 |
| Docling | 0.86 | 0.90 | 0.89 | 0.80 | 0.73초/페이지 |
| OpenDataLoader local | 0.84 | 0.91 | 0.49 | 0.74 | **0.05초/페이지** |
| Marker | 0.83 | 0.89 | 0.81 | 0.80 | 53.9초/페이지 |
| MinerU | 0.82 | 0.86 | 0.87 | 0.74 | 5.96초/페이지 |
| PyMuPDF4LLM | 0.57 | 0.89 | 0.40 | 0.41 | 0.09초/페이지 |

2026년 3월 하순에 공개된 값이다. OpenDataLoader 팀이 직접 만든 벤치마크라는 점을 감안해야 하며, 코드는 [opendataloader-bench](https://github.com/opendataloader-project/opendataloader-bench)에서 재현할 수 있다. Local 모드의 테이블 점수 0.49는 이 글의 예시에서 본 구조 손실과 방향이 같다.

Overall은 인용 시점을 확인해야 한다. v2.1.1 README에는 Local 모드가 0.72로 적혀 있었고 같은 시기 벤치마크 저장소에는 0.84였다. 며칠 뒤 개발팀은 [README의 Overall 값을 수정했다](https://github.com/opendataloader-project/opendataloader-pdf/commit/066ee9e6). Docling은 0.86에서 0.88로, PyMuPDF4LLM은 0.57에서 0.73으로 올랐다. 2026년 12월 기준 [README](https://github.com/opendataloader-project/opendataloader-pdf#extraction-benchmarks)의 값은 Hybrid 0.907, Docling 0.882, Local 0.831이다.

## 참고

- [OpenDataLoader GitHub](https://github.com/opendataloader-project/opendataloader-pdf)
- [PyPI: opendataloader-pdf](https://pypi.org/project/opendataloader-pdf/)
- [[2026-03-26-PDF-파서-5종-비교-분석|PDF 파서 5종 비교]]
- [[2026-03-26-Docling-PDF-파서-분석|Docling 분석]] - 같은 Apache 2.0/MIT 진영
