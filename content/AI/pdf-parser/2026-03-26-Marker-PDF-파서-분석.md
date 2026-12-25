---
title: Marker - 품질은 최고지만 안정성이 발목 잡는 PDF 파서
date: 2026-03-26
tags:
  - pdf-parser
  - document-ai
  - rag
  - marker
  - surya-ocr
  - layout-analysis
draft: false
enableToc: true
description: "Surya OCR 기반 PDF 파서 Marker v1.10.1의 구조를 분석하고 READoc 논문 92편으로 측정한다. 성공한 34편에서 80.6% Edit Similarity를 냈지만 58편이 실패했고, 원인은 Apple Silicon MPS 백엔드 버그로 추정된다."
summary: "Marker v1.10.1은 제목 레벨, LaTeX 수식, 이미지 참조를 함께 출력한다. READoc 92편 중 34편만 성공했고 성공분의 Edit Similarity는 80.6%였다. 실패는 문서 길이와 무관했으며 Apple Silicon MPS 백엔드 버그로 추정된다."
published: 2026-03-26
modified: 2026-12-25
---
Marker는 제목 레벨, LaTeX 수식, 이미지 참조를 한 Markdown에 담아 주는 파서다. READoc 논문 92편으로 v1.10.1을 측정했을 때 성공한 34편의 Edit Similarity는 80.6%였지만 58편이 같은 유형의 인덱스 오류로 실패했다. 이 오류는 PyTorch의 Apple Silicon(MPS) 백엔드 버그로 보고된 것과 메시지가 같으므로, Mac에서 v1.x를 쓰는 것은 피하고 CUDA나 CPU, 또는 2.x에서 다시 시험하는 편이 맞다.

> 이 글의 분석과 측정은 v1.10.1 기준이다. [2.0.0](https://github.com/datalab-to/marker/releases/tag/v2.0.0)(2026-07-20)에서 추론 구조와 라이선스가 바뀌었으므로 아래 실패율, 속도, 메모리 수치를 2.x에 적용하면 안 된다.

## 적합한 용도 (v1.10.1)

| 사용처 | 적합도 | 이유 |
|---|---|---|
| 소량 문서, 결과를 사람이 확인하는 작업 | 적합 | 제목, 수식, 이미지가 모두 필요할 때 |
| 학술 논문 | 적합 | LaTeX 수식, 참조, 이미지 보존. 실패한 문서의 대체 파서 필요 |
| 대량 배치 처리 | 제한적 | 측정 환경에서 63% 실패, 성공해도 237초/문서 |
| 상용 프로젝트 | 제한적 | GPL 코드와 모델 가중치 사용 조건 |

대량 처리나 안정성이 중요하면 [[2026-03-26-Docling-PDF-파서-분석|Docling]](MIT, 92편 모두 성공, 3.4초)이나 [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU]](92편 모두 성공, 69초)가 낫다.

## 기본 정보

| 항목 | 내용 |
|---|---|
| 개발자 | Vik Paruchuri / Datalab |
| GitHub | [datalab-to/marker](https://github.com/datalab-to/marker) |
| 분석 버전 | v1.10.1 ([2025-09-30](https://pypi.org/project/marker-pdf/1.10.1/)) |
| 라이선스 | 코드 GPL-3.0, 모델 가중치는 수정 OpenRAIL-M |
| GitHub Stars | ~33,000+ (2026년 3월) |
| Python | 3.10+ |
| GPU | 선택 (MPS/CUDA 가속 가능) |
| 모델 크기 | ~2GB+ (Surya 모델들) |
| 메모리 | ~5.2GB RAM 사용 |
| 관련 프로젝트 | [Surya OCR](https://github.com/datalab-to/surya) (동일 개발자) |

라이선스는 코드와 모델을 따로 봐야 한다. [v1.10.1 README](https://github.com/datalab-to/marker/tree/v1.10.1#commercial-usage) 기준으로 코드는 GPL이라 배포하는 제품에 포함하면 소스 공개 의무가 생기고, 가중치는 연구, 개인, 투자금이나 매출 200만 달러 미만 스타트업에만 무료다. 2026년 12월 기준 [2.x](https://github.com/datalab-to/marker#commercial-usage)는 코드가 Apache 2.0으로 바뀌었고 가중치의 무료 기준은 500만 달러 미만이다.

## 내부 파이프라인

```mermaid
flowchart TB
    A["PDF"] --> B["Surya 레이아웃 감지<br/>읽기 순서 결정"]
    B --> C["텍스트 추출<br/>필요하면 Surya OCR"]
    C --> D["테이블 구조 인식"]
    C --> E["수식·코드 블록 처리"]
    D --> F["Markdown 생성"]
    E --> F
```

같은 개발자가 만든 Surya가 레이아웃 감지, OCR, 읽기 순서, 테이블 인식을 모두 맡는다. 90개 이상 언어를 지원한다. 반대로 Surya에서 오류가 나면 Marker 변환 전체가 멈춘다. 아래 실패도 여기에 해당한다.

Markdown을 만들 때 다른 파서보다 많은 정보를 남긴다.

- 제목: `#`, `###`, `####`로 레벨을 나눔
- 위첨자/아래첨자: `<sup>`, `<sub>` HTML 태그
- 이미지: `![](_page_1_Figure_1.jpeg)` 형태로 본문 위치에 참조
- 코드 블록: 코드 영역을 별도로 인식
- 내부 참조: `[\[1\]](#page-9-0)` 형태의 링크

## 설치 및 사용법

```bash
uv venv marker-env --python 3.12
source marker-env/bin/activate
uv pip install marker-pdf
```

### Python API

```python
from marker.converters.pdf import PdfConverter
from marker.models import create_model_dict
from marker.config.parser import ConfigParser

# 모델 로딩 (최초 1회, 시간 소요)
config = ConfigParser({})
model_dict = create_model_dict()
converter = PdfConverter(
    config=config.generate_config_dict(),
    artifact_dict=model_dict
)

# 변환
rendered = converter("input.pdf")
markdown = rendered.markdown
images = rendered.images  # dict: filename → PIL.Image
```

첫 실행에는 모델 로딩에 수 분이 걸린다. 변환할 때마다 `create_model_dict()`를 부르지 말고 한 번 만든 converter를 재사용한다.

### 주요 설정

| 파라미터 | 설명 |
|---|---|
| `force_ocr` | 모든 페이지에 OCR 강제 적용 |
| `output_format` | 출력 형식 (markdown, json, html) |
| `languages` | OCR 언어 지정 |

## 파싱 결과 예시 (Attention Is All You Need)

같은 부분의 다른 파서 출력은 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에 있다.

### 제목: 레벨을 나누지만 계층은 불완전

![원본 PDF 1페이지](https://i.imgur.com/yGlyfRM.png)

```markdown
# Attention Is All You Need
# Abstract
# 3 Model Architecture
### 3.1 Encoder and Decoder Stacks
# <span id="page-2-0"></span>3.2 Attention
#### Scaled Dot-Product Attention
```

비교한 파서 가운데 하위 절을 다른 레벨로 표시한 것은 Marker뿐이다. 다만 3.1절은 `###`인데 같은 깊이의 3.2절은 `#`이다. 이 레벨을 그대로 청크 경계로 쓰면 3.2절이 3장에서 떨어져 나간다.

### 테이블: LaTeX 수식 보존

![원본 Table 1](https://i.imgur.com/6G5zOeN.png)

```markdown
| Layer Type | Complexity per Layer | Sequential<br>Operations | Maximum Path Length |
|---|---|---|---|
| Self-Attention | $O(n^2 \cdot d)$ | O(1) | O(1) |
| Recurrent | $O(n \cdot d^2)$ | O(n) | O(n) |
```

셀 안의 지수까지 LaTeX로 남긴 파서는 Marker가 유일했다.

### 수식: LaTeX 변환

![원본 수식](https://i.imgur.com/1u67v7H.png)

```latex
$$Attention(Q, K, V) = \operatorname{softmax}(\frac{QK^T}{\sqrt{d_k}})V$$
```

렌더링 결과:

$$Attention(Q, K, V) = \operatorname{softmax}(\frac{QK^T}{\sqrt{d_k}})V$$

이미지 입력으로 잰 [[2026-03-26-OmniDocBench-파싱-성능-비교|OmniDocBench]]에서도 수식 Edit Distance가 0.258로 MinerU(0.421)보다 낮았다.

### 이미지: 본문 위치에 참조

이 논문에서 JPEG 6개를 추출했고, Markdown에서 `![](_page_X_Figure_Y.jpeg)` 형태로 참조한다. Python API에서는 PIL.Image 객체로 받는다.

### 본문

```markdown
# 1 Introduction

## 1.1 A Richer Picture of Academic Mathematics

What do mathematicians do? Ask a pure mathematician...

![](_page_1_Figure_1.jpeg)

Figure 1: A "mathematical pyramid"...
```

READoc 논문의 출력 일부다. 1장과 1.1절의 레벨, 이미지 위치, 문단 구분이 원문과 맞는다.

## READoc 벤치마크 결과

| 메트릭 | 값 |
|---|---|
| Edit Similarity (성공한 34편) | 80.6% |
| Edit Similarity (실행한 92편, 실패는 0%) | 29.8% |
| 전체 처리 시간 | 9,139초 (92문서, 152분) |
| 문서당 평균 시간 (성공분) | 237초 |
| 처리 성공 | 34/92 (37%) |

| 파서 | Edit Similarity (성공분) | 처리 성공 | 속도 | 라이선스 (측정 버전) |
|---|---|---|---|---|
| **Marker 1.10.1** | 80.6% | 34/92 | 237초 | GPL-3.0 + 모델 가중치 별도 |
| MinerU 2.7.6 (MPS) | 77.2% | 92/92 | 69초 | AGPL-3.0 |
| Docling 2.81.0 | 74.3% | 92/92 | 3.4초 | MIT |
| PyMuPDF4LLM 1.27.2.2 | 73.4% | 92/92 | 1.9초 | AGPL-3.0 + 레이아웃 모듈 별도 |
| LiteParse 1.3.0 | 50.7% | 92/92 | 0.1초 | Apache 2.0 |

80.6%는 다섯 파서 중 가장 높지만 Marker가 처리에 성공한 34편만의 평균이다. 다른 파서는 Marker가 실패한 58편까지 포함한 평균이므로 이 표만으로 Marker의 품질이 3.4%p 앞선다고 결론 내릴 수 없다. 같은 34편으로 맞춰 비교해야 한다.

> 다른 글에 나오는 27.4%와 34/100은 PDF를 받지 못한 8편도 실패로 센 값이다.

## 실패 원인: MPS 백엔드 버그로 추정

58개 문서가 다음과 같은 인덱스 범위 오류로 멈췄다. 숫자는 문서마다 다르다.

```
index 8192 is out of bounds: 2, range 0 to 4756
```

숫자 8192 때문에 토큰 길이 제한처럼 보이지만 문서 길이로는 설명되지 않는다. 4페이지 문서도 실패했고 62페이지 문서도 성공했다. Surya 저장소에는 같은 형식의 오류가 [Apple Silicon에서 PyTorch MPS의 `.max()` 연산이 잘못된 인덱스를 돌려주는 버그](https://github.com/datalab-to/surya/issues/490)로 보고되어 있다. 보고자가 시험한 우회 방법은 다음과 같다.

| 방법 | 결과 |
|---|---|
| `TORCH_DEVICE=cpu` | 동작하지만 약 10배 느림 |
| `PYTORCH_ENABLE_MPS_FALLBACK=1` | 효과 없음 |
| `--page_range`로 나눠 처리 | 빈도만 줄어듦 |

[MPS에서만 이 연산을 CPU로 옮기는 수정안](https://github.com/datalab-to/surya/pull/493)은 병합되지 않았다. Surya 2에서 모델 구조가 바뀌면서 필요 없어졌다는 이유로 닫혔다. 따라서 63% 실패율은 이 측정 환경의 결과이며, CUDA에서도 같은 비율로 실패한다는 뜻은 아니다. CUDA와 2.x의 성공률은 측정하지 않았다.

## 참고

- [Marker GitHub](https://github.com/datalab-to/marker)
- [Surya OCR GitHub](https://github.com/datalab-to/surya)
- [[2026-03-26-Docling-PDF-파서-분석]] - Docling 분석
- [[2026-03-23-MinerU-2x-파이프라인-분석]] - MinerU 2.x 분석
- [[2026-03-25-PyMuPDF4LLM-PDF-파서-분석]] - PyMuPDF4LLM 분석
- [[2026-03-26-LiteParse-PDF-파서-분석]] - LiteParse 분석
