---
title: LayoutLM
date: 2024-04-04
tags:
- document-ai
- nlp
- deep-learning
- computer-vision
- multimodal
- layout-analysis
- ocr
draft: false
enableToc: true
description: "LayoutLM V1부터 V3까지 텍스트, 레이아웃, 이미지를 결합하는 방식이 어떻게 바뀌었는지 비교하고 평가 데이터셋을 정리한 글이다."
summary: "LayoutLM은 텍스트, 단어의 위치, 이미지를 함께 쓰는 문서 이해(VrDU) 모델이다. V1은 텍스트와 레이아웃을 함께 사전학습했고, V2는 이미지를 사전학습에 넣었으며, V3는 CNN 없이 이미지 패치를 직접 입력한다. 사전학습과 평가에 쓰인 데이터셋과 버전별 성능을 비교한다."
published: 2024-04-04
modified: 2026-12-26
---
송장이나 양식 같은 문서는 텍스트만 뽑아서는 뜻을 알기 어렵다. 어떤 값이 어느 항목의 값인지가 위치로 표현되기 때문이다. LayoutLM은 텍스트, 단어의 위치(레이아웃), 이미지를 함께 입력받아 이런 문서를 이해하는 모델이다. V1에서 V3로 오면서 이미지 정보가 미세조정 단계에서 사전학습 단계로 들어왔고, 별도 CNN도 사라졌다.

## 시각적으로 풍부한 문서 이해(VrDU)

시각적으로 풍부한 문서 이해(Visually-rich Document Understanding, VrDU)는 스캔 이미지나 PDF 형태의 비즈니스 문서에서 필요한 정보를 추출하는 작업이다. 텍스트(Text), 시각(Visual), 레이아웃(Layout) 정보를 모두 다룬다. 아래 송장에서 송장 번호, 배송지, 합계 금액을 구분하려면 글자와 함께 위치를 봐야 한다.

![송장에서 송장 번호, 주소, 수량, 합계 같은 항목을 색으로 구분한 VrDU 예시](https://i.imgur.com/LsfvFEU.png)

## LayoutLM V1에서 V3까지

| 버전 | 이미지 입력 | 사전학습 과제 | FUNSD F1 (Base/Large) | RVL-CDIP 정확도 (Base/Large) |
|------|-------------|---------------|-----------------------|------------------------------|
| [V1](https://arxiv.org/abs/1912.13318) | 단어 영역을 Faster R-CNN으로 추출, 미세조정에서만 사용 | 텍스트와 2D 위치로 가린 단어 맞히기 | 79.27 / 77.89 | 94.42 / 91.90 |
| [V2](https://arxiv.org/abs/2012.14740) | 페이지 이미지를 ResNeXt-FPN으로 인코딩 | V1의 과제에 텍스트-이미지 정렬과 매칭 추가 | 82.76 / 84.20 | 95.25 / 95.64 |
| [V3](https://arxiv.org/abs/2204.08387) | 이미지 패치를 선형 변환해 직접 입력, CNN 없음 | 텍스트와 이미지 양쪽을 가리고 복원, 단어-패치 정렬 | 90.29 / 92.08 | 95.44 / 95.93 |

성능은 V3 논문의 Table 1에서 가져왔다. V1의 Base는 이미지를 함께 쓴 값이고 Large는 텍스트와 레이아웃만 쓴 값이라 크기에 따른 차이로 비교할 수 없다. V3는 단어 대신 텍스트 줄 같은 구간(segment) 단위 위치를 쓰는데, 논문은 이 방식이 FUNSD에 유리할 수 있어 단어 단위 모델과 직접 비교하기 어렵다고 적었다.

### V1: 텍스트와 레이아웃을 함께 사전학습

BERT에 2D 위치 임베딩을 더한 구조다. OCR로 얻은 단어의 경계 상자 좌표를 입력해 같은 단어라도 페이지 어디에 있는지 구분한다. 텍스트와 레이아웃을 함께 사전학습한 첫 모델이다. 이미지 특징은 미세조정 단계에서만 쓰므로 사전학습이 시각 정보를 배우지는 못한다.

### V2: 이미지를 사전학습에 포함

페이지 이미지를 텍스트와 함께 Transformer에 넣고, 단어 사이의 상대 위치를 반영하는 spatial-aware self-attention을 추가했다. 이미지에서 일부 텍스트 줄을 가린 뒤 가려진 단어를 맞히는 과제(Text-Image Alignment)와, 이미지와 텍스트가 같은 페이지의 것인지 맞히는 과제(Text-Image Matching)로 두 정보의 관계를 배운다.

### V3: CNN 없는 단일 구조

이미지를 패치로 잘라 텍스트와 같은 방식으로 입력한다. CNN 백본이 없어 파라미터가 줄었다. Base 기준으로 V2가 200M, V3가 133M이다. 가린 이미지 패치를 복원하는 과제가 추가돼 문서 분류나 레이아웃 분석처럼 이미지 중심인 작업에도 쓸 수 있다.

## 학습과 평가에 쓰인 데이터셋

| 데이터셋 | 용도 | 작업 | 평가 지표 |
|----------|------|------|-----------|
| IIT-CDIP | 사전학습 | 스캔 문서 | 해당 없음 |
| FUNSD | 양식 이해 | 엔티티 라벨링, 연결 | F1 |
| Kleister-NDA | 계약서 이해 | 정해진 항목 4개 추출 | F1 |
| SROIE, CORD | 영수증 이해 | 정해진 항목 추출 | F1 |
| RVL-CDIP | 문서 분류 | 16개 클래스 분류 | 정확도 |
| DocVQA | 질의응답 | 문서 이미지에 대한 질문에 답변 | ANLS |

### IIT-CDIP

정식 이름은 Illinois Institute of Technology Complex Document Information Processing Test Collection이다. 6백만 개 이상의 스캔 문서와 11백만 개 이상의 문서 이미지로 구성된다. 아래 예시처럼 OCR 결과에 오류가 많다.

![IIT-CDIP의 스캔 문서, 오류가 섞인 OCR 결과, 메타데이터 예시](https://i.imgur.com/Ed06F9e.png)

### FUNSD (Form Understanding in Noisy Scanned Documents)

스캔한 양식에서 키-값 쌍을 추출한다. 시맨틱 엔티티를 질문, 답변, 헤더, 기타로 분류하는 시맨틱 라벨링과, 엔티티 간의 관계를 예측하는 시맨틱 링킹으로 나뉜다.

![FUNSD에서 질문과 답변 엔티티를 연결한 예시](https://i.imgur.com/ZDa5luO.png)

### Kleister-NDA

비밀유지계약서(NDA)에서 당사자(party), 관할권(jurisdiction), 효력 발생일(effective_date), 기간(term)을 찾는다. FUNSD보다 문서가 길고 레이아웃이 복잡하다.

### SROIE와 CORD

SROIE(Scanned Receipts OCR and Key Information Extraction)는 스캔한 영수증에서 회사명, 주소, 날짜, 총액을 추출한다. CORD(A Consolidated Receipt Dataset for Post-OCR Parsing)는 항목을 더 세밀하게 나눈다.

### RVL-CDIP (Ryerson Vision Lab Complex Document Information Processing)

문서 이미지를 편지, 양식, 이메일, 손글씨, 광고, 과학 보고서 등 16개 클래스로 분류한다.

![RVL-CDIP의 16개 문서 클래스 예시](https://i.imgur.com/tE1OE9Z.png)

### DocVQA와 ANLS

DocVQA는 문서 이미지를 보고 질문에 답하는 작업이다. 평가 지표 ANLS(Average Normalized Levenshtein Similarity)는 정답과 답변의 편집 거리를 길이로 정규화한 유사도의 평균이다.

$$
s = \begin{cases} 1 - NL & NL < 0.5 \\ 0 & NL \geq 0.5 \end{cases}, \qquad NL = \frac{\text{Levenshtein Distance}}{\max(\text{두 문자열의 길이})}
$$

정답이 여러 개면 가장 높은 점수를 쓴다. OCR이 글자 몇 개를 틀려도 부분 점수를 주고, 절반 이상 다르면 0점으로 처리한다. 정의는 [ST-VQA 논문](https://arxiv.org/abs/1905.13648)에서 나왔고 [DocVQA](https://arxiv.org/abs/2007.00398)도 이를 쓴다.

## 활용 분야

청구서와 계약서의 자동 처리, 양식의 필드 추출, 문서 분류, 문서 질의응답에 쓸 수 있다. 단어와 좌표가 입력이므로 스캔 문서에서는 OCR 품질이 결과에 영향을 준다. PDF에서 텍스트를 읽는 방법은 [[RAG용 PDF Loader 비교]]에, 표나 그림 같은 시각 자료를 추출하고 활용하는 방법은 [[문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용 연구]]에 정리했다.
