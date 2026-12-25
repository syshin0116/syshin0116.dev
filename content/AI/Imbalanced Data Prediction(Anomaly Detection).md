---
title: Imbalanced Data Prediction(Anomaly Detection)
date: 2024-03-18
tags:
- anomaly-detection
- imbalanced-data
- classification
- clustering
- machine-learning
- deep-learning
draft: false
enableToc: true
description: "불균형 데이터의 이상치 탐지를 지도학습 분류와 비지도 이상 탐지로 나눠 시도한 모델, 샘플링 기법, 라이브러리를 정리한 글이다."
summary: "PyCaret으로 분류 모델 16개를 비교하고 CatBoost로 샘플링 기법을 비교했다. 비지도학습에서는 PyOD, DeepOD, PyThresh를 살펴봤다. 지도학습에서는 CatBoost와 과대표집 조합이, 비지도학습에서는 Isolation Forest와 DeepSVDD가 좋은 성능을 보였다."
published: 2024-03-18
modified: 2026-12-26
---
불균형 데이터에서 이상치를 찾는 두 방향, 지도학습 분류와 비지도 이상 탐지를 실험하고 정리했다. 지도학습에서는 CatBoost 같은 앙상블 모델이 좋은 성능을 보였고 과대표집(OverSampling)을 적용하면 더 올라갔다. 비지도학습에서는 Isolation Forest와 DeepSVDD가 좋았다. 이상 탐지 방법의 분류와 SMOTE의 원리는 [[Anomaly Detection|이상 탐지]] 글에 있다.

## 차원 축소와 클러스터링으로 데이터 살펴보기

모델을 돌리기 전에 [[차원 축소 (Dimensionality Reduction) 기법|차원 축소 기법]]인 PCA, [[T-SNE|t-SNE]], UMAP으로 데이터를 2D나 3D로 그려 이상치가 따로 모이는지 확인할 수 있다.

클러스터링에서는 주요 클러스터에서 멀리 떨어진 점을 이상치로 본다. DBSCAN은 어느 클러스터에도 속하지 않는 점에 `-1`을 붙인다.

```python
from sklearn.cluster import DBSCAN
import numpy as np

# DBSCAN 클러스터링을 사용한 이상치 탐지
dbscan = DBSCAN(eps=0.5, min_samples=5)
clusters = dbscan.fit_predict(X)

# -1로 레이블된 포인트는 이상치로 간주
outliers = np.where(clusters == -1)[0]
```

`eps`는 거리의 절댓값이므로 데이터에 맞춰 정해야 한다. `make_classification`으로 만든 20차원 데이터 2,000개에 위 값을 그대로 쓰면 모든 점이 이상치로 나온다. 특성을 표준화하고 최근접 이웃 거리의 분포를 본 뒤 `eps`를 고른다.

## 지도학습 분류 모델

PyCaret으로 아래 분류 모델 16개를 테스트해 상위 3개를 고르고, Stratified K-Fold 5-fold 교차검증으로 점수를 비교했다.

- 트리와 앙상블: Random Forest, Extra Trees, Extreme Gradient Boosting, CatBoost, Ada Boost, Decision Tree, Gradient Boosting, Light Gradient Boosting Machine
- 선형, 판별 분석: Linear Discriminant Analysis, Quadratic Discriminant Analysis, Logistic Regression, Ridge, SVM(Linear Kernel)
- 기타: K Neighbors, Naive Bayes, Dummy Classifier

> [!Note]
> 불균형 데이터에서는 정확도(Accuracy)보다 F1-score, Precision, Recall을 본다. 다수 클래스만 예측해도 정확도는 높게 나오기 때문이다.

### CatBoost로 비교한 샘플링 기법

PyCaret에서 성능이 가장 좋았던 CatBoost로 샘플링 기법을 비교했다.

| 방법 | 내용 | 장점 | 단점 |
|------|------|------|------|
| Base | 불균형 상태 그대로 학습 | 원본 데이터 보존 | 다수 클래스에 편향됨 |
| UnderSampling(과소표집) | 다수 클래스 샘플을 줄여 균형을 맞춤 | 학습 속도 향상 | 정보 손실 가능성 |
| OverSampling(과대표집) | SMOTE 등으로 소수 클래스 샘플을 늘림 | 정보 보존 | 과적합 위험 |

교차검증과 함께 쓸 때는 각 fold의 학습 데이터에만 샘플링을 적용해야 한다. 나누기 전에 전체 데이터를 샘플링하면 검증 데이터의 정보가 학습에 섞여 점수가 부풀려진다. imbalanced-learn은 [`Pipeline`에 샘플러를 넣는 방법](https://imbalanced-learn.org/stable/common_pitfalls.html)을 권한다.

## 비지도 이상 탐지 모델

레이블이 없어도 이상치 점수를 계산할 수 있다. 점수를 정상과 이상으로 나누는 임계값은 따로 정해야 한다.

![이상치 점수 그래프와 정규화한 임계값 추정 결과(Scaled minmax threshold estimation)](https://i.imgur.com/JlLa3Ms.png)

### PyOD

PyOD는 이상치 탐지 알고리즘을 같은 인터페이스로 제공하는 파이썬 라이브러리다. Isolation Forest, Local Outlier Factor(LOF), One-Class SVM, CBLOF(Cluster-Based Local Outlier Factor)를 사용했다.

```python
from pyod.models.iforest import IForest
from pyod.models.knn import KNN

# Isolation Forest를 사용한 이상치 탐지
clf_if = IForest()
clf_if.fit(X_train)
y_pred_if = clf_if.predict(X_test)

# KNN을 사용한 이상치 탐지
clf_knn = KNN()
clf_knn.fit(X_train)
y_pred_knn = clf_knn.predict(X_test)
```

`predict()`의 임계값은 `contamination`(예상 이상치 비율)으로 정해지고 기본값은 0.1이다. 실제 이상치 비율이 이와 다르면 값을 직접 넘기거나 `decision_function()`의 점수에 별도 임계값을 적용한다.

### DeepOD

[DeepOD](https://github.com/xuhongzuo/DeepOD)는 딥러닝 기반 이상치 탐지 라이브러리다.

- DeepSVDD: 정상 데이터를 감싸는 초구(hypersphere) 경계를 학습하는 비지도 모델
- GOAD: 자기지도학습으로 정상 패턴을 학습하는 비지도 모델
- DevNet: 소수의 이상치 레이블을 함께 쓰는 약지도(weakly-supervised) 모델

### PyThresh

[PyThresh](https://pythresh.readthedocs.io/en/latest/)는 이상치 점수에서 임계값을 정하는 라이브러리다. IQR, MAD, GESD 같은 통계 기반 방법과 여러 임계값을 결합하는 COMB를 제공한다. `contamination`을 미리 알 수 없을 때 PyOD의 점수에 적용할 수 있다.

## 레이블 유무에 따른 선택

레이블이 있으면 지도학습 분류 모델에 샘플링을 조합하고, 없으면 비지도 모델의 점수에 임계값을 정하는 순서로 시작한다. 실제 시스템에서는 여러 모델의 앙상블에 도메인 지식을 결합하는 편이 좋다.
