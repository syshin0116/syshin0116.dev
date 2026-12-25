---
title: 차원 축소 (Dimensionality Reduction) 기법
date: 2023-09-12
tags:
- dimensionality-reduction
- pca
- t-sne
- umap
- machine-learning
- visualization
draft: false
enableToc: true
description: "PCA, t-SNE, UMAP의 원리와 코드를 정리하고 목적별 선택 기준을 비교한 글이다."
summary: "전처리나 압축에는 선형 방법인 PCA를 먼저 쓰고, 군집을 눈으로 확인할 때는 t-SNE나 UMAP을 쓴다. 세 방법의 원리와 scikit-learn, umap-learn 코드, 결과를 읽을 때의 주의점을 정리했다."
published: 2023-09-12
modified: 2026-12-26
---
고차원 데이터는 시각화하기 어렵고 계산 비용이 크며, 차원이 늘수록 점 사이의 거리가 비슷해지는 차원의 저주도 겪는다. 차원 축소는 데이터의 주요 구조를 남기면서 특성 수를 줄인다. 전처리나 압축이 목적이면 PCA를 먼저 쓰고, 군집을 눈으로 확인하려면 t-SNE나 UMAP을 쓴다.

| 방법 | 유형 | 장점 | 단점 | 적합한 용도 |
|------|------|------|------|-------------|
| PCA | 선형 | 빠르고, 축마다 설명된 분산을 알 수 있음 | 비선형 관계를 포착하지 못함 | 데이터 압축, 노이즈 제거, 빠른 시각화 |
| t-SNE | 비선형 | 가까운 점끼리의 관계를 잘 보존 | 계산 비용이 크고 새 데이터를 변환하기 어려움 | 2D, 3D 군집 시각화 |
| UMAP | 비선형 | t-SNE보다 빠르고 새 데이터도 변환 가능 | 하이퍼파라미터에 따라 결과가 달라짐 | 대규모 데이터 시각화, 머신러닝 전처리 |

차원 축소는 [[Anomaly Detection|이상 탐지]]와 [[Imbalanced Data Prediction(Anomaly Detection)|불균형 데이터 처리]]의 전처리로도 쓰인다.

아래 코드는 모두 같은 데이터를 쓴다.

```python
from sklearn.datasets import load_digits

# 8x8 손글씨 숫자 이미지: 1,797개, 64차원
data, labels = load_digits(return_X_y=True)
```

## PCA (Principal Component Analysis)

PCA는 데이터의 분산이 가장 큰 방향(주성분)으로 데이터를 투영한다. 주성분은 공분산 행렬의 고유벡터이고, 고유값이 큰 순서대로 골라 차원을 줄인다. 노이즈 제거, 시각화, 특징 추출, 압축에 쓴다.

```python
from sklearn.decomposition import PCA  
import matplotlib.pyplot as plt

# PCA 모델 생성 (2차원으로 축소)
pca = PCA(n_components=2) 

# 데이터 변환
reduced_data = pca.fit_transform(data)

# 설명된 분산 비율 확인
print(f"설명된 분산 비율: {pca.explained_variance_ratio_}")

# 결과 시각화
plt.figure(figsize=(10, 8))
plt.scatter(reduced_data[:, 0], reduced_data[:, 1], alpha=0.7)
plt.xlabel('First Principal Component')
plt.ylabel('Second Principal Component')
plt.title('PCA Result')
plt.show()
```

위 데이터에서 두 주성분이 설명하는 분산은 각각 14.9%와 13.6%다. 합쳐도 28.5%이므로 이 2차원 그림에는 원래 분산의 3분의 1도 담기지 않는다. PCA 결과를 해석하기 전에 `explained_variance_ratio_`를 확인해야 하는 이유다.

> [!Note]
> scikit-learn의 `PCA`는 평균만 빼고 표준편차로 나누지는 않는다. 특성의 단위가 서로 다르면 값의 범위가 큰 특성이 주성분을 차지하므로 `StandardScaler`로 먼저 표준화한다.

## t-SNE (t-Distributed Stochastic Neighbor Embedding)

t-SNE는 점 사이의 유사도를 확률로 바꾸고, 저차원에서도 그 확률이 비슷해지도록 점을 배치하는 비선형 방법이다. 고차원에서는 가우시안 분포를, 저차원에서는 t-분포를 쓴다. 가까운 점끼리의 관계는 잘 보존하지만 군집 사이의 거리와 군집의 크기는 해석하기 어렵고, 결과가 `perplexity` 같은 하이퍼파라미터에 민감하다. 원래 알고리즘의 계산 비용은 O(n²)이다. 수식과 매개변수는 [[T-SNE|t-SNE 글]]에 따로 정리했다.

```python
from sklearn.manifold import TSNE  
import matplotlib.pyplot as plt

# t-SNE 모델 생성
tsne = TSNE(n_components=2, perplexity=30, max_iter=1000, random_state=42)

# 데이터 변환
reduced_data = tsne.fit_transform(data)

# 결과 시각화
plt.figure(figsize=(10, 8))
plt.scatter(reduced_data[:, 0], reduced_data[:, 1], c=labels, cmap='viridis', alpha=0.7)
plt.colorbar()
plt.title('t-SNE Visualization')
plt.show()
```

반복 횟수 인자는 scikit-learn 1.5에서 `n_iter`가 [`max_iter`로 바뀌었다](https://scikit-learn.org/stable/modules/generated/sklearn.manifold.TSNE.html). 1.4 이하에서는 `n_iter`를 쓰고, 2026년 12월 기준 1.10.0에서는 `n_iter`를 넘기면 `TypeError`가 난다.

## UMAP (Uniform Manifold Approximation and Projection)

[UMAP](https://arxiv.org/abs/1802.03426)은 리만 기하학과 대수적 위상수학에 근거해 데이터의 매니폴드(manifold) 구조를 그래프로 근사하고, 이를 저차원으로 옮긴다. t-SNE보다 계산이 빨라 대규모 데이터셋에도 적용할 수 있고, [학습한 모델로 새 데이터를 변환](https://umap-learn.readthedocs.io/en/latest/transform.html)할 수 있어 시각화 외에 전처리에도 쓴다.

t-SNE보다 전역 구조를 더 잘 보존한다고 알려져 있지만, 이 차이가 [초기화 방식에서 나온다는 반론](https://www.nature.com/articles/s41587-020-00809-z)도 있다. 두 방법을 비교할 때는 초기화를 같게 맞추는 편이 안전하다.

```python
import umap
import matplotlib.pyplot as plt

# UMAP 모델 생성
reducer = umap.UMAP(n_neighbors=15, min_dist=0.1, n_components=2, random_state=42)

# 데이터 변환
reduced_data = reducer.fit_transform(data)

# 결과 시각화
plt.figure(figsize=(10, 8))
plt.scatter(reduced_data[:, 0], reduced_data[:, 1], c=labels, cmap='viridis', alpha=0.7)
plt.colorbar()
plt.title('UMAP Visualization')
plt.show()
```

`n_neighbors`를 키우면 넓은 범위의 구조를, 줄이면 가까운 점끼리의 구조를 더 반영한다. `min_dist`는 저차원에서 점들이 얼마나 촘촘하게 모일 수 있는지 정한다.
