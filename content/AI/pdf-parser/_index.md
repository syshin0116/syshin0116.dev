---
title: PDF 파서 비교 분석 시리즈
date: 2026-03-23
tags:
  - pdf-parser
  - document-ai
  - rag
draft: false
enableToc: true
description: PDF 파서 6종을 직접 설치하고 READoc(arXiv 논문 92개)과 OmniDocBench(이미지 93개)로 품질과 속도를 측정해 비교하는 시리즈.
---

PDF 파서 6종을 직접 설치하고 두 벤치마크로 품질과 속도를 측정한 시리즈다. 논문 PDF에서는 MinerU가 품질과 안정성을 함께 갖췄지만 문서당 69초가 걸렸다. Docling과 PyMuPDF4LLM은 문서당 1.9초와 3.4초로 훨씬 빠르면서 유사도 차이는 4%p 이내였다. Marker는 성공한 문서의 유사도가 가장 높았지만 92개 중 34개만 처리했다.

- READoc: arXiv 논문 PDF 92개를 파싱해 정답(GT) Markdown과 전체 텍스트 유사도를 비교
- OmniDocBench: 이미지 93개를 파싱해 텍스트, 테이블, 수식, 읽기 순서를 요소별로 평가

## 상황별 선택

| 상황 | 먼저 볼 파서 | 근거 |
|---|---|---|
| 스캔 문서나 이미지, 표가 많은 문서 | MinerU | OmniDocBench 텍스트, 테이블, 읽기 순서 1위 |
| 텍스트 PDF를 대량 처리 | Docling, PyMuPDF4LLM | 문서당 3.4초, 1.9초에 유사도 74.3%, 73.4% |
| 허용적 라이선스가 필수인 상용 서비스 | Docling, OpenDataLoader | MIT, Apache 2.0 |
| 수식 정확도가 우선인 소량 문서 | Marker | OmniDocBench 수식 1위, 처리 실패 대비 필요 |
| 구조보다 속도가 중요한 전처리 | LiteParse | 문서당 0.1초, 유사도 50.7% |

## 메트릭 읽는 법

| 메트릭 | 범위 | 방향 | 의미 | 예시 |
|---|---|---|---|---|
| Edit Similarity | 0~100% | 높을수록 좋음 | GT와 같은 정도 | 77.2% = 77.2% 일치 |
| Edit Distance | 0~1 | 낮을수록 좋음 | GT와 다른 정도 | 0.073 = 7.3%만 다름 (92.7% 정확) |
| TEDS | 0~1 | 높을수록 좋음 | 테이블 HTML 트리 구조 유사도 | 0.633 = 63.3% 구조 일치 |
| 성공률 | 0~100% | 높을수록 좋음 | 에러 없이 파싱 완료한 비율 | 34/100 = 34% |

## 속도와 품질

가로축은 로그 척도다. 처리 시간이 약 2초에서 237초로 늘어나는 동안 유사도는 73.4%에서 80.6%로 오른다.

![문서당 처리 시간과 Edit Similarity 산점도. 오른쪽 위로 갈수록 느리고 품질이 높다](https://i.imgur.com/3Opw3uV.png)

## READoc 결과

논문 100개를 표본으로 뽑았지만 8개는 arXiv에서 404가 나와 실제 대상은 92개다. 성공률의 92/100은 받은 PDF를 모두 처리했다는 뜻이다. `Sim(전체)`는 실패를 0점으로 넣은 값이고 `Sim(성공분)`은 처리한 문서만 평균한 값이다.

![READoc Edit Similarity 비교](https://i.imgur.com/JbCuSUt.png)

| 파서 | 성공률 | Sim(전체) | Sim(성공분) | Median | 속도(문서당) | 라이선스 |
|---|---|---|---|---|---|---|
| MinerU (MPS) | 92/100 | 71.1% | **77.2%** | 78.9% | 69초 | AGPL-3.0 |
| Marker | 34/100 | 27.4% | **80.6%** | 80.8% | 237초 | GPL-3.0 |
| Docling | 92/100 | 68.3% | **74.3%** | 77.9% | 3.4초 | MIT |
| PyMuPDF4LLM | 92/100 | 67.6% | **73.4%** | 75.8% | 1.9초 | AGPL-3.0 |
| OpenDataLoader | 91/100 | 66.1% | **72.6%** | 75.9% | ~3초 | Apache 2.0 |
| LiteParse | 92/100 | 46.6% | **50.7%** | 45.6% | 0.1초 | Apache 2.0 |

점수는 GT Markdown 대비 Normalized Edit Distance로 계산했다. PyMuPDF4LLM과 Docling은 워밍업 후 3회 반복한 median이고, MinerU와 Marker는 1회 측정값이다. 뒤의 두 파서는 문서당 69~237초가 걸려 반복하지 않았다. 자세한 방법은 [METHODOLOGY.md](https://github.com/syshin0116/pdf-parser-comparison/blob/main/METHODOLOGY.md)에 있다.

> [!info] 2026년 12월 기준 라이선스
>
> 표의 라이선스는 측정한 버전의 것이다. MinerU는 [3.1.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.0-released)부터 Apache 2.0 기반의 [MinerU Open Source License](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md)로, Marker는 코드가 [Apache 2.0](https://github.com/datalab-to/marker#readme)으로 바뀌었다. Marker의 모델 가중치에는 매출과 투자 규모에 따라 상업적 사용을 제한하는 별도 라이선스가 적용된다.

## OmniDocBench 요소별 결과

MinerU가 텍스트, 테이블, 읽기 순서에서 앞섰고 수식은 Marker가 가장 정확했다. 입력이 모두 이미지여서 텍스트가 들어 있는 PDF의 결과와는 순위가 다를 수 있다. PyMuPDF4LLM과 LiteParse는 PDF에서 텍스트를 추출하는 방식이라 이미지를 입력할 수 없어 제외했다.

![OmniDocBench 레이더 차트](https://i.imgur.com/XXzFgPL.png)

| 요소 | 메트릭 | MinerU | Marker | Docling | 해석 |
|---|---|---|---|---|---|
| 텍스트 | Edit Dist ↓ | **0.073** | 0.220 | 0.607 | MinerU 92.7% 정확 |
| 수식 | Edit Dist ↓ | 0.421 | **0.258** | - | Marker 74.2% 정확 |
| 테이블 | TEDS ↑ | **0.633** | 0.562 | 0.300 | MinerU 63.3% 구조 일치 |
| 읽기 순서 | Edit Dist ↓ | **0.092** | 0.230 | 0.395 | MinerU 90.8% 정확 |

자세한 분석은 [[2026-03-26-OmniDocBench-파싱-성능-비교|OmniDocBench 파싱 성능 비교]]에 있다.

## 글 목록

### ML 파이프라인 파서

- [[MinerU - PDF Parser|MinerU 1.x 소개]]: `magic-pdf` 시절의 구성과 사용 후기
- [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU 2.x 파이프라인 분석]]: 2.7.6의 YOLOv10, UniMERNet, SLANET+ 구성과 CPU, MPS 성능 비교
- [[2026-03-26-Docling-PDF-파서-분석|Docling]]: IBM이 만든 MIT 라이선스 파서. Heron RT-DETRv2와 TableFormer 사용
- [[2026-03-26-Marker-PDF-파서-분석|Marker]]: Surya OCR 기반. 성공한 문서의 품질은 가장 높지만 안정성이 낮음

### 규칙 기반과 경량 파서

- [[2026-03-25-PyMuPDF4LLM-PDF-파서-분석|PyMuPDF4LLM]]: 경량 GNN과 규칙 기반. GPU 없이 문서당 1.9초
- [[2026-03-26-LiteParse-PDF-파서-분석|LiteParse]]: LlamaIndex의 TypeScript 파서. 문서당 0.1초
- [[2026-03-27-OpenDataLoader-PDF-파서-분석|OpenDataLoader PDF v2]]: 한컴의 Java 파서. Apache 2.0, 프롬프트 인젝션 감지

### 벤치마크 비교

- [[2026-03-26-OmniDocBench-파싱-성능-비교|OmniDocBench 요소별 파싱 성능 비교]]: 텍스트, 테이블, 수식, 읽기 순서를 나눠 평가
- [[2026-03-26-PDF-파서-5종-비교-분석|PDF 파서 5종 비교 분석]]: 같은 문서의 헤딩, 테이블, 수식, 이미지 결과를 직접 비교

### 추가 예정 (GPU 서버 확보 시)

- DeepSeek-OCR 2 (3B VLM, API 또는 CUDA)
- olmOCR 2 (7B VLM, vLLM + CUDA)
- Dolphin v2 (3B VLM, ByteDance)
