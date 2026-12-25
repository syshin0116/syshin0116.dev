---
title: OmniDocBench로 측정한 PDF 파서별 파싱 성능 - 텍스트, 테이블, 수식, 읽기 순서
date: 2026-03-26
tags:
  - pdf-parser
  - benchmark
  - omnidocbench
  - document-ai
  - rag
  - mineru
  - docling
  - marker
draft: false
enableToc: true
description: "OmniDocBench v1.5의 93페이지로 MinerU, Docling, Marker의 텍스트, 테이블, 수식, 읽기 순서 파싱 성능을 따로 측정하고, 입력 종류에 따른 선택 기준을 정리한다."
summary: "OmniDocBench v1.5에서 93페이지를 뽑아 세 파서를 요소별로 측정했다. MinerU가 텍스트, 테이블, 읽기 순서에서 1위, Marker가 수식에서 1위였고 Docling은 이미지 입력에서 점수가 크게 낮았다."
published: 2026-03-26
modified: 2026-12-25
---
스캔 문서나 이미지 PDF를 파싱해야 하면 비교한 세 파서 가운데 MinerU가 가장 낫고, 수식 인식만 보면 Marker가 앞선다. Docling은 이미지 입력에서 점수가 크게 떨어지므로 텍스트 레이어가 있는 PDF에 쓰는 편이 맞다. OmniDocBench v1.5에서 뽑은 93페이지로 텍스트, 테이블, 수식, 읽기 순서를 따로 측정한 결과다.

## 상황별 선택 기준

| 상황 | 추천 파서 | 이유 |
|---|---|---|
| 스캔 문서, 이미지 PDF | MinerU | 텍스트, 테이블, 읽기 순서 1위 |
| 수식 비중이 큰 이미지 문서 | Marker | 수식 Edit Distance가 가장 낮음(0.258) |
| 텍스트 기반 PDF, 상용 프로젝트 | Docling (MIT) | PDF 텍스트 추출 점수(READoc 74.3%)가 높고 라이선스 제약이 적음 |
| 대량 배치 처리 | Docling 또는 PyMuPDF4LLM | 속도와 안정성 |

아래 두 행은 이미지 벤치마크로는 판단할 수 없어 READoc 결과를 근거로 했다. 제목, 테이블, 수식의 실제 출력은 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에 있다.

## OmniDocBench를 추가로 쓴 이유

[[2026-03-23-MinerU-2x-파이프라인-분석|이전 글들]]의 비교에 쓴 READoc Edit Similarity는 전체 텍스트 유사도만 측정한다. 점수가 낮아도 테이블 구조가 깨졌는지, 수식이 LaTeX로 변환되지 않았는지, 읽기 순서가 틀렸는지 구분할 수 없다. [OmniDocBench](https://arxiv.org/abs/2412.07626)(CVPR 2025)는 이 요소들을 나눠서 채점한다.

## 측정 조건

| 항목 | 내용 |
|---|---|
| 데이터셋 | [OmniDocBench v1.5](https://huggingface.co/datasets/opendatalab/OmniDocBench) |
| 전체 규모 | 1,355 페이지, 9종 문서, 영어+중국어 |
| 샘플 | 93개 (문서 유형별 균등 샘플링, seed=42) |
| 입력 | JPG 페이지 이미지 |
| 정답 | JSON (텍스트, 테이블 HTML, 수식 LaTeX, 읽기 순서) |
| 평가 도구 | [OmniDocBench 공식 evaluator](https://github.com/opendatalab/OmniDocBench) (quick_match) |
| 머신 | Apple Silicon Mac |

| 파서 | 버전과 실행 장치 | 처리한 페이지 |
|---|---|---|
| MinerU | v2.7.6, pipeline 백엔드, MPS | 70/93 (파일명 충돌로 23개 누락) |
| Docling | v2.81.0, CPU | 91/93 |
| Marker | v1.10.1, CPU | 90/93 |

입력이 이미지라 OCR이 필수다. PDF 내부 텍스트를 읽는 PyMuPDF4LLM과 LiteParse는 대상에서 뺐다.

공식 evaluator는 [예측 파일이 없는 페이지를 건너뛴다](https://github.com/opendatalab/OmniDocBench/blob/v1_5/dataset/end2end_dataset.py). 그래서 MinerU 점수는 70페이지, 나머지는 90~91페이지에서 나온 값이고, 누락된 23페이지가 어려운 페이지였다면 MinerU 점수가 실제보다 높게 나왔을 수 있다.

## 메트릭 읽는 법

### Normalized Edit Distance (텍스트, 수식, 읽기 순서)

```
Edit Distance = Levenshtein Distance(예측, 정답) / max(len(예측), len(정답))
```

0.0이면 정답과 같고 1.0이면 완전히 다르다. 0.073은 문자 기준으로 7.3%를 고쳐야 정답이 된다는 뜻이다. `1 - Edit Distance`를 정확도처럼 읽으면 92.7%다.

### TEDS와 TEDS-S (테이블)

TEDS(Tree Edit Distance-based Similarity)는 테이블을 HTML 트리로 바꿔 `<tr>`, `<td>`, `rowspan`, `colspan` 구조와 셀 내용을 함께 비교한다. 1.0이 완전 일치다. TEDS-S(Structure Only)는 셀 내용을 무시하고 구조만 보므로 TEDS와 같거나 높다. 두 값의 차이가 크면 구조는 맞지만 셀 글자를 잘못 읽었다는 뜻이다.

## 요소별 결과: 수식을 뺀 모든 요소에서 MinerU 1위

![OmniDocBench 레이더 차트. 텍스트, 테이블, 읽기 순서는 MinerU, 수식은 Marker가 가장 높다](https://i.imgur.com/XXzFgPL.png)

| 요소 | 메트릭 | MinerU | Marker | Docling | 최고 |
|---|---|---|---|---|---|
| 텍스트 | Edit Dist ↓ | **0.073** | 0.220 | 0.607 | MinerU |
| 수식 | Edit Dist ↓ | 0.421 | **0.258** | - | Marker |
| 테이블 | TEDS ↑ | **0.633** | 0.562 | 0.300 | MinerU |
| 테이블 구조 | TEDS-S ↑ | **0.670** | 0.651 | 0.469 | MinerU |
| 읽기 순서 | Edit Dist ↓ | **0.092** | 0.230 | 0.395 | MinerU |

> ↓는 낮을수록, ↑는 높을수록 좋다.

2위 Marker의 오류가 MinerU의 몇 배인지 보면 텍스트는 약 3배, 읽기 순서는 2.5배다. 테이블 구조(TEDS-S)는 두 파서가 비슷하고, 셀 내용까지 보는 TEDS에서 차이가 벌어진다.

### Overall 점수

공식 리더보드의 v1.5 계산식은 `((1 - Text_ED) × 100 + Table_TEDS × 100 + Formula_CDM) / 3`이다. CDM(수식을 렌더링해 비교하는 지표) 환경이 없어 수식 항을 `(1 - Formula_ED) × 100`으로 근사했다.

| 파서 | 텍스트 점수 | 테이블 점수 | 수식 점수 | Overall (근사) |
|---|---|---|---|---|
| MinerU | 92.7 | 63.3 | 57.9 | **71.3** |
| Marker | 78.0 | 56.2 | 74.2 | 69.5 |
| Docling | 39.3 | 30.0 | 0 | 23.1 |

Docling의 수식 0점은 인식 성능을 나타내지 않는다. [수식 LaTeX 변환](https://docling-project.github.io/docling/usage/enrichments/)이 기본으로 꺼져 있어 채점할 수식 출력이 없었다.

### 공식 리더보드와 비교할 수 없는 이유

| 모델 | Overall (v1.5, 1,355페이지) | 비고 |
|---|---|---|
| PaddleOCR-VL | 92.86 | 0.9B 공개 VLM |
| MinerU 2.5 | 90.67 | 1.2B 공개 VLM |
| Qwen3-VL-235B | 89.15 | 235B VLM |
| Marker 1.8.2 | 71.30 | 파이프라인 방식 |

앞의 세 값은 글을 쓴 2026년 3월에 옮긴 것이고 Marker 값은 [v1.5 리더보드](https://github.com/opendatalab/OmniDocBench/tree/v1_5)에서 가져왔다. 2026년 12월 기준 같은 표의 MinerU 2.5는 90.93이다.

리더보드의 MinerU 2.5는 이 글에서 실행한 MinerU 2.7.6의 pipeline 백엔드와 다른 모델이다. 2.5는 페이지 전체를 읽는 VLM이고 pipeline은 요소별 소형 모델의 조합이다. 여기에 93개 샘플과 수식 근사까지 겹치므로 71.3과 90.67의 차이를 버전 간 성능 차이로 읽으면 안 된다. 이 글의 점수는 세 파서를 서로 비교하는 데만 쓴다.

벤치마크 자체도 바뀌었다. 2026년 12월 기준 OmniDocBench의 main 브랜치는 v1.7이며 1,651페이지로 늘었고, v1.6에서 [매칭 알고리즘이 교체됐다](https://github.com/opendatalab/OmniDocBench#updates). 점수를 인용할 때는 버전을 함께 적어야 한다.

## 결과 해석

### MinerU: 요소별 전용 모델

MinerU의 pipeline 백엔드는 요소마다 다른 모델을 쓴다. 자세한 흐름은 [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU 파이프라인 분석]]에 정리했다.

- 레이아웃: DocLayout-YOLO (YOLOv10)
- 텍스트: PytorchPaddleOCR (109개 언어, PyTorch 재구현)
- 테이블: PP-LCNet 분류 후 SLANET+ / UNet 구조 인식
- 수식: YOLOv8 MFD 감지 후 UniMERNet 인식

### Marker: 수식에서 우위

Marker의 수식 Edit Distance는 0.258로 MinerU의 0.421보다 낮다. Surya의 Recognition 모델이 수식을 LaTeX로 옮기는 능력이 UniMERNet보다 좋을 수 있다. 다만 LaTeX 문자열 비교라서 `\mathrm`과 `\operatorname`처럼 화면에서는 비슷한 표기 차이도 오류로 센다. 렌더링 결과를 비교하는 CDM으로는 격차가 달라질 수 있다.

### Docling: 이미지 입력에서 낮은 점수

Docling은 네 요소 모두 가장 낮았다. 원인은 이 측정만으로 특정할 수 없다. Docling 2.81.0은 OCR 엔진을 자동으로 고르며 [macOS에서는 Apple Vision을 쓰는 ocrmac이 1순위](https://github.com/docling-project/docling/blob/v2.81.0/docling/models/stages/ocr/auto_ocr_model.py)인데, 실행 때 어느 엔진이 선택됐는지는 확인하지 못했다. 같은 Docling이 PDF 입력에서는 READoc 74.3%를 냈으므로 강점은 PDF 텍스트 추출에 있다.

## 입력에 따라 달라지는 순위

| 파서 | READoc (PDF 입력, 성공분 Edit Similarity) | OmniDocBench (이미지 입력, Overall 근사) |
|---|---|---|
| MinerU | 77.2% (92편) | **71.3** |
| Marker | 80.6% (92편 중 성공한 34편) | 69.5 |
| Docling | 74.3% (92편) | 23.1 |

MinerU는 두 입력에서 모두 안정적으로 높다. Marker의 READoc 점수는 성공한 34편만의 평균이라 92편 평균과 나란히 비교할 수 없다. Docling은 PDF 입력에서 MinerU와 3%p 차이지만 이미지 입력에서는 크게 뒤진다.

## 이미지(Figure) 추출은 별도 확인 필요

OmniDocBench 정답에는 figure 어노테이션이 1,249개 있지만 공식 evaluator에 이미지 추출 메트릭이 없다. 대신 READoc 92개 문서에서 각 파서가 Markdown에 넣은 이미지 참조(`![`) 수를 셌다.

| 파서 | 이미지 참조 수 (92문서 합계) | 방식 |
|---|---|---|
| MinerU | 506 | 레이아웃 감지(YOLO)로 Figure 영역 추출 후 JPG 저장 |
| Marker | 172 | Surya 레이아웃으로 Figure 감지 후 JPEG 저장 |
| PyMuPDF4LLM | 3 (기본값은 0) | `write_images=True` 필요 |
| Docling | 0 | 기본 Markdown export에 이미지 미포함 |
| LiteParse | 0 | 이미지 추출 기능 없음 |

이 수치는 추출량이며 정확도와 다르다. 잘못된 영역을 이미지로 잘라도 수가 늘어난다. Marker의 172개는 성공한 34편에서만 나온 값이라 MinerU와의 차이도 추출 성향의 차이로 볼 수 없다. 정확도를 재려면 정답 figure의 바운딩 박스와 추출 영역의 IoU를 비교해야 한다.

기본 설정에서 이미지를 바로 얻는 파서는 MinerU와 Marker다. Docling은 `generate_picture_images`, PyMuPDF4LLM은 `write_images`를 켜야 한다.

## 참고

- [OmniDocBench GitHub](https://github.com/opendatalab/OmniDocBench)
- [OmniDocBench Paper (CVPR 2025)](https://arxiv.org/abs/2412.07626)
- [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU 파이프라인 분석]]
- [[2026-03-26-Docling-PDF-파서-분석|Docling 분석]]
- [[2026-03-26-Marker-PDF-파서-분석|Marker 분석]]
