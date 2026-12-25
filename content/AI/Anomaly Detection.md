---
title: Anomaly Detection
date: 2024-03-12
tags:
- anomaly-detection
- machine-learning
- deep-learning
- imbalanced-data
- classification
- autoencoder
draft: false
enableToc: true
description: "이상 탐지(Anomaly Detection) 방법을 지도, 준지도, 비지도 학습으로 나눠 비교하고 불균형 데이터 처리 기법을 정리한 글이다."
summary: "이상 탐지 방법은 쓸 수 있는 레이블에 따라 고른다. 비정상 레이블이 충분하면 지도학습, 정상 샘플만 있으면 준지도학습, 레이블이 없으면 비지도학습을 쓴다. 각 방식의 장단점과 대표 논문, SMOTE 같은 샘플링 기법을 정리했다."
published: 2024-03-12
modified: 2026-12-26
---
이상 탐지(Anomaly Detection)는 데이터셋에서 정상 패턴과 다른 샘플을 찾는 기술이다. 제조업의 결함 탐지, 금융 사기 탐지, 네트워크 침입 감지, 의료 진단에 쓰인다. 어떤 방법을 쓸지는 가진 레이블에 따라 정해진다.

| 방식 | 학습에 쓰는 데이터 | 장점 | 단점 |
|------|--------------------|------|------|
| 지도학습 | 정상과 비정상 샘플, 레이블 있음 | 판정 정확도가 높음 | 비정상 샘플을 모으는 데 시간과 비용이 들고 클래스 불균형을 다뤄야 함 |
| 준지도학습(One-Class) | 정상 샘플만 | 비정상 샘플 없이 학습 가능 | 지도학습보다 정확도가 떨어짐 |
| 비지도학습 | 레이블 없음, 대부분 정상이라고 가정 | 레이블링이 필요 없음 | 정확도가 높지 않고 하이퍼파라미터에 매우 민감함 |

이 분류와 장단점은 이호성의 [Anomaly Detection 개요 [1]](https://hoya012.github.io/blog/anomaly-detection-overview-1/)을 바탕으로 정리했다.

## 데이터셋 예시: 기업 파산 예측

[Kaggle의 Company Bankruptcy Prediction 데이터셋](https://www.kaggle.com/datasets/fedesoriano/company-bankruptcy-prediction)은 1999년부터 2009년까지 대만 경제 저널에서 수집한 재무 비율로 기업의 파산 여부를 예측하는 데이터다. 목표 열은 "Bankrupt?"(0: 아니오, 1: 예)이고, 특성은 자산수익률(ROA), 총이익, 영업 및 순이익과 비용, 현금 흐름, 세금, 성장률, 부채, 매출 등이다.

같은 데이터를 배포하는 [UCI 저장소](https://archive.ics.uci.edu/dataset/572/taiwanese+bankruptcy+prediction)의 파일을 세어 보면 기업 6,819개 중 파산은 220개로 3.2%다. 모두 정상이라고 답해도 정확도가 96.8%가 나오므로 정확도만으로는 모델을 평가할 수 없다. 특성 95개 중 71개는 0에서 1 사이 값이지만, 나머지 24개에는 1을 크게 넘는 값(최대 약 100억)이 섞여 있어 스케일을 확인하고 써야 한다.

이 데이터를 다루는 방법은 [[Imbalanced Data Prediction(Anomaly Detection)|불균형 데이터 처리]] 글에서 이어진다.

## 지도학습 기반 이상 탐지 (Supervised Anomaly Detection)

정상과 비정상 샘플에 모두 레이블이 있는 데이터로 학습한다. 비정상 샘플의 종류를 다양하게 확보할수록 성능이 올라간다. 그러나 산업 현장에서는 비정상 샘플이 정상 샘플보다 훨씬 드물게 발생해 클래스 불균형(Class-Imbalance) 문제가 생긴다. 이를 줄이려고 데이터 증강(Data Augmentation), 손실 함수 재설계(Loss function redesign), 배치 샘플링(Batch Sampling)을 쓴다.

## 준지도학습 기반 이상 탐지 (Semi-supervised Anomaly Detection)

클래스 불균형이 매우 심하면 정상 샘플만으로 모델을 학습시킨다. One-Class Classification이라고도 한다. 정상 샘플을 둘러싸는 판별 경계(discriminative boundary)를 정하고, 그 경계를 최대한 좁혀 밖에 있는 샘플을 모두 비정상으로 본다.

대표적인 방법은 [One-Class SVM](http://www.jmlr.org/papers/volume2/manevitz01a/manevitz01a.pdf)과 이를 딥러닝으로 확장한 [Deep SVDD](https://proceedings.mlr.press/v80/ruff18a.html)다. Deep SVDD는 아래 그림처럼 신경망으로 정상 샘플을 작은 초구(hypersphere) 안에 모은다.

![Deep SVDD 방법론 모식도](https://i.imgur.com/2xcDa9N.png)

다른 접근법도 있다.

- Energy 기반: [Deep structured energy based models for anomaly detection, 2016](https://arxiv.org/abs/1605.07717)
- Deep Autoencoding Gaussian Mixture Model: [DAGMM, 2018 ICLR](https://sites.cs.ucsb.edu/~bzong/doc/iclr18-dagmm.pdf)
- GAN 기반: [Anomaly Detection with Generative Adversarial Networks for Multivariate Time Series, 2018](https://arxiv.org/pdf/1809.04758.pdf)
- 자기지도학습(Self-Supervised Learning) 기반: [Deep Anomaly Detection Using Geometric Transformations, 2018 NeurIPS](https://papers.nips.cc/paper/8183-deep-anomaly-detection-using-geometric-transformations.pdf)

## 비지도학습 기반 이상 탐지 (Unsupervised Anomaly Detection)

대부분의 데이터가 정상이라고 가정하고 레이블 없이 학습한다. 차원을 줄였다가 복원할 때 오차가 큰 샘플을 비정상으로 보는 방식이 많다. PCA(주성분 분석)로도 할 수 있고, 신경망 기반으로는 Autoencoder를 가장 많이 쓴다.

Autoencoder는 입력을 잠재 공간(latent space)으로 압축(Encoding)하고 원본과 가깝게 복원(Decoding)한다. 정상 데이터로 학습한 모델은 결함을 잘 복원하지 못하므로, 입력과 출력의 차이가 임계값을 넘는 곳이 이상 부위가 된다.

![autoencoder 기반 unsupervised anomaly detection](https://i.imgur.com/ON4BC4F.png)

성능은 잠재 변수(latent variable)의 차원인 코드 크기(code size), 입력과 출력의 차이를 계산하는 방식, 손실 함수(loss function)에 따라 크게 달라진다.

관련 논문은 다음과 같다.

- [Improving Unsupervised Defect Segmentation by Applying Structural Similarity to Autoencoders](https://arxiv.org/pdf/1807.02011.pdf)
- [Deep Autoencoding Models for Unsupervised Anomaly Segmentation in Brain MR Images](https://arxiv.org/pdf/1804.04488.pdf)
- [MVTec AD – A Comprehensive Real-World Dataset for Unsupervised Anomaly Detection](https://www.mvtec.com/research-teaching/datasets/mvtec-ad)

아래 표는 비슷하게 쓰이는 용어를 레이블 유무, 비정상 샘플의 정의, 정상 클래스 개수로 나눠 정리한 것이다.

![Anomaly Detection 관련 3가지 용어의 분류 방법 정리](https://i.imgur.com/C947qx3.png)

## 불균형 데이터 처리 기법

지도학습에서 클래스 불균형을 줄이는 기본 방법은 다수 클래스를 덜 쓰는 언더샘플링과 소수 클래스를 늘리는 오버샘플링이다.

![오버샘플링과 언더샘플링](https://i.imgur.com/IXz5Spf.png)

### 오버샘플링(Oversampling)과 SMOTE

SMOTE(Synthetic Minority Over-sampling Technique)는 소수 클래스 샘플과 그 최근접 이웃 사이를 보간해 새 데이터를 만든다. 같은 샘플을 복사하지 않고 두 점을 잇는 선분 위에 새 점을 놓는다.

![SMOTE 작동 원리](https://blog.kakaocdn.net/dn/GaITt/btqGmTl4AeX/qkrQ3yl4LjsNyDorwyr5Gk/img.png)

```python
# imbalanced-learn 패키지 사용 예시
from imblearn.over_sampling import SMOTE 
# 검증 데이터나 테스트 데이터가 아닌 학습데이터에서만 오버샘플링 사용
smote = SMOTE(random_state=11) 
X_train_over, y_train_over = smote.fit_resample(X_train, y_train)
```

오버샘플링을 하면 모델이 양성으로 예측하는 비율이 높아져 재현율은 올라가고 정밀도는 내려가는 경향이 있다. 놓친 이상과 잘못 울린 경보 중 어느 쪽의 비용이 큰지 보고 적용 여부를 정한다.

### 언더샘플링(Undersampling)

다수 클래스의 샘플 수를 줄인다. 계산 비용이 줄지만 정보를 잃을 수 있어 데이터가 많지 않으면 주의한다.

## 그 밖의 모델

변분 오토인코더(Variational Autoencoder, VAE)는 오토인코더의 잠재 공간을 확률 분포로 바꾼 생성 모델이다. 복원 오차 대신 입력이 나올 확률을 이상 점수로 쓸 수 있다.

[UniTS](https://zitniklab.hms.harvard.edu/projects/UniTS/)([GitHub 저장소](https://github.com/mims-harvard/UniTS))는 시계열용 통합 모델이다. 이상 탐지 전용은 아니며 예측, 분류, 결측치 보완, 이상 탐지를 한 모델로 처리한다.

특성이 많다면 [[차원 축소 (Dimensionality Reduction) 기법|차원 축소 기법]]을 전처리로 함께 쓸 수 있다.
