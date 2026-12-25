---
title: T-SNE (t-distributed stochastic neighbor embedding)
date: 2024-03-16
tags:
- dimensionality-reduction
- t-sne
- visualization
- machine-learning
- deep-learning
- Data-Science
draft: false
enableToc: true
description: "고차원 데이터를 2D나 3D로 시각화하는 비선형 차원 축소 기법 t-SNE의 원리, 매개변수, 해석할 때의 주의점을 정리한 글이다."
summary: "t-SNE는 고차원과 저차원에서 점 쌍의 유사도를 확률 분포로 나타내고 두 분포의 KL-divergence를 최소화한다. 가까운 점끼리의 관계를 보는 시각화에 알맞지만, 군집의 크기와 군집 사이의 거리는 의미가 없을 수 있다."
published: 2024-03-16
modified: 2026-12-26
---
t-SNE(t-distributed stochastic neighbor embedding)는 고차원 데이터를 2차원이나 3차원으로 옮겨 시각화하는 비선형 차원 축소 기법이다. 고차원에서 가까운 점을 저차원에서도 가깝게 두는 데 집중하므로 군집을 확인하기에 좋다. 대신 군집의 크기나 군집 사이의 거리는 그대로 믿을 수 없다.

![MNIST 숫자 이미지를 t-SNE로 2차원에 옮긴 산점도. 같은 숫자끼리 군집을 이룬다](https://i.imgur.com/ivLJbS5.png)

## 차원 축소가 필요한 이유와 방법

특성(feature)이 많으면 특성 사이의 관계를 파악하거나 데이터를 그려 보기 어렵고, 모델의 과적합 위험과 훈련 시간도 늘어난다. 특성 수를 줄이는 방법은 세 갈래로 나뉜다.

| 방법 | 내용 | 특징 |
|------|------|------|
| 특성 제거(Feature Elimination) | 특성을 삭제 | 간단하지만 삭제한 특성의 정보를 잃음 |
| 특성 선택(Feature Selection) | 통계적 방법으로 중요도 순위를 매겨 선택 | 정보 손실 가능성이 있고, 데이터셋이 바뀌면 순위도 달라질 수 있음 |
| 특성 추출(Feature Extraction) | 기존 특성을 조합해 새 특성을 생성 | 선형(예: PCA)과 비선형(예: t-SNE) 방법이 있음 |

PCA, UMAP과의 비교와 코드는 [[차원 축소 (Dimensionality Reduction) 기법|차원 축소 기법]] 글에 정리했다.

## t-SNE의 원리

[원 논문](https://www.jmlr.org/papers/v9/vandermaaten08a.html)의 절차는 세 단계다.

1. 고차원에서 점 $x_i$를 중심으로 한 정규 분포를 두고, $x_j$를 이웃으로 고를 조건부 확률 $p_{j|i}$를 구한다. 이를 대칭으로 만들어 점 쌍의 결합 확률로 바꾼다.

$$
p_{ij} = \frac{p_{j|i} + p_{i|j}}{2n}
$$

2. 저차원의 점 $y_i$, $y_j$에는 자유도 1인 Student t-분포로 결합 확률을 정의한다.

$$
q_{ij} = \frac{(1 + \lVert y_i - y_j \rVert^2)^{-1}}{\sum_{k \neq l} (1 + \lVert y_k - y_l \rVert^2)^{-1}}
$$

3. 두 분포의 차이인 KL-divergence를 경사 하강법(gradient descent)으로 최소화한다.

$$
KL(P \parallel Q) = \sum_{i \neq j} p_{ij} \log \frac{p_{ij}}{q_{ij}}
$$

저차원에서 t-분포를 쓰는 까닭은 꼬리가 두껍기 때문이다. 2차원에는 고차원에서 적당히 떨어져 있던 점을 모두 놓을 공간이 부족한데, t-분포를 쓰면 이런 점을 더 멀리 배치할 수 있다. KL-divergence는 $p_{ij}$가 큰 쌍, 즉 원래 가까웠던 쌍이 멀어질 때 벌점이 크므로 국소적 구조(local structure)를 우선 보존한다.

아래 그림에서 ①은 고차원의 점과 유사도 행렬이다. ②에서 임의로 놓은 저차원의 점들이 ③을 거쳐 ④로 가면서 유사도 행렬이 ①과 비슷해진다.

![고차원의 유사도 행렬에 맞춰 저차원 점의 배치가 바뀌는 과정](https://velog.velcdn.com/images%2Fswan9405%2Fpost%2F64fec274-7ce8-4a0d-b16e-3a16385cee84%2Fimage.png)

## 주요 매개변수

- perplexity: 유효 이웃 수를 정한다. 보통 5-50 사이에서 고르고, 데이터가 많을수록 큰 값을 쓴다. 표본 수보다는 작아야 한다.
- 학습률(learning rate): 경사 하강법의 스텝 크기다. 너무 높으면 점들이 공처럼 고르게 퍼지고, 너무 낮으면 한곳에 뭉친다.
- 반복 횟수(iterations): scikit-learn은 250회 이상을 권하고 기본값은 1000회다. 너무 적으면 최적화가 끝나지 않는다.

값의 범위와 기본값은 [scikit-learn 문서](https://scikit-learn.org/stable/modules/generated/sklearn.manifold.TSNE.html)를 따랐다. 같은 문서는 특성이 아주 많을 때 PCA 등으로 50차원 정도까지 먼저 줄이기를 권한다.

## 결과를 해석할 때의 주의점

- 군집의 크기와 군집 사이의 거리는 의미가 없을 수 있다. t-SNE가 밀도가 다른 영역의 거리를 고르게 맞추기 때문이다. [How to Use t-SNE Effectively](https://distill.pub/2016/misread-tsne/)에서 매개변수를 바꿔 가며 확인할 수 있다.
- 초기화와 매개변수에 따라 결과가 달라진다. perplexity를 바꿔 여러 번 그려 보고 공통으로 나타나는 구조만 믿는다.
- 계산 비용이 크다. 원래 알고리즘은 O(n²)이고, scikit-learn의 기본값인 Barnes-Hut 근사는 O(n log n)이다.
- 새 데이터를 기존 그림에 추가하기 어렵다(out-of-sample extension 문제). 새 데이터를 계속 변환해야 하면 PCA나 UMAP을 고려한다.

## 활용 사례

t-SNE는 MNIST 같은 이미지 데이터, 유전자 발현 데이터, 단어 임베딩, 소셜 네트워크 구조를 시각화하는 데 쓰인다. [[Anomaly Detection|이상 탐지(Anomaly Detection)]]나 [[Imbalanced Data Prediction(Anomaly Detection)|불균형 데이터 예측]]에서는 정상 데이터와 이상 데이터가 어떻게 섞여 있는지 먼저 살펴보는 용도로 쓸 수 있다. 그림에서 두 집단이 겹친다고 해서 원래 공간에서도 구분할 수 없다는 뜻은 아니다.
