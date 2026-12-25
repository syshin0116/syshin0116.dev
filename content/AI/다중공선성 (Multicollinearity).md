---
title: 다중공선성 (Multicollinearity)
date: 2025-04-22
tags:
- AI
- machine-learning
- Statistics
- regression
- Feature Engineering
draft: false
enableToc: true
description: "다중공선성이 회귀 계수에 미치는 영향, VIF와 조건수로 진단하는 방법, 분석 목적에 따른 처리 방법을 정리한 글이다."
summary: "다중공선성(Multicollinearity)은 독립 변수들이 강한 선형 관계를 가질 때 나타나며 계수 추정을 불안정하게 하고 표준 오차를 키운다. VIF로 진단하고, 5~10을 넘으면 처리 여부를 검토한다. 예측이 목적이고 변수 관계가 유지된다면 처리하지 않아도 되고, 계수를 해석해야 하면 변수 제거나 변환을, 변수가 많으면 Ridge, Lasso, Elastic Net을 고려한다. 상수항을 빠뜨린 VIF 계산 같은 코드 주의점과 공정 시계열 데이터(RTIS)에 적용하는 순서도 다룬다."
published: 2025-04-22
modified: 2026-12-26
---
다중공선성(Multicollinearity)은 회귀 분석과 기계 학습에서 독립 변수(설명 변수)들이 서로 강한 선형 관계를 가지는 현상이다. 계수 추정이 불안정해지고 표준 오차가 커져 개별 변수의 영향을 해석하기 어렵다. 반면 예측이 목적이고 변수 사이의 관계가 새 데이터에서도 유지된다면 처리하지 않아도 되는 경우가 많다. 그래서 진단하기 전에 계수를 해석할지, 예측만 할지부터 정한다.

## 다중공선성의 개념과 발생 원인

주택 가격을 예측하는 모델에 '주택 면적(m²)'과 '방의 개수'를 함께 넣는 경우가 대표적이다. 두 변수가 함께 커지므로 가격이 어느 쪽 때문에 올랐는지 나누기 어렵다.

발생 방식에 따라 나누면 다음과 같다.

- 구조적 다중공선성(Structural multicollinearity): 모델에 항을 만들어 넣으면서 생긴다. X와 X² 같은 다항식 항, 상호작용 항(X₁ × X₂)이 그 예다.
- 데이터 다중공선성(Data multicollinearity): 데이터 자체의 상관관계에서 생긴다. 실험을 설계하지 않고 수집한 관찰 데이터에서 흔하다.

정도에 따라서는 한 독립 변수를 다른 변수들의 선형 조합으로 정확히 표현할 수 있는 완전 다중공선성(Perfect Multicollinearity)과, 상관은 높지만 정확한 선형 관계는 아닌 불완전 다중공선성(Imperfect Multicollinearity)으로 나눈다.

자주 생기는 원인은 다음과 같다.

1. 변수가 본질적으로 관련됨 (예: 키와 몸무게)
2. 기존 변수에서 파생된 변수 추가 (예: 나이와 출생 연도)
3. 특정 조건에서만 데이터를 수집해 변수 간 관계가 강해짐
4. 같은 개념을 측정하는 변수를 여러 개 포함
5. 독립 변수 수에 비해 표본이 적음. 피처 수가 관측치 수보다 많으면 완전 다중공선성이 된다.

사회경제 지표, 동시에 집행한 마케팅 채널, 경기에 함께 반응하는 금융 지표, 건강 지표, 부동산의 지리적 특성, 시계열의 시차 변수처럼 함께 움직이는 변수를 다룰 때 의심해 볼 만하다.

## 다중공선성의 문제점

최소제곱법의 계수 추정량과 분산은 다음과 같다.

$$
\mathbf{b} = (X^T X)^{-1} X^T \mathbf{y}, \qquad \mathrm{Var}(\mathbf{b}) = \sigma^2 (X^T X)^{-1}
$$

독립 변수들이 선형 관계에 가까울수록 $X^T X$는 역행렬이 없는 상태에 가까워지고 역행렬의 원소가 커진다. 여기서 다음 문제가 생긴다.

1. 계수 추정의 불안정성: 데이터가 조금만 바뀌어도 계수가 크게 변하고 부호가 뒤집히기도 한다.
2. 표준 오차 증가: 실제로 영향이 있는 변수도 유의하지 않게 나올 수 있다.
3. 해석의 어려움: 변수들이 함께 움직여 개별 변수의 영향을 분리할 수 없다.
4. 수치적 불안정성: 역행렬 계산에서 오차가 커진다. 완전 다중공선성이면 계수가 하나로 정해지지 않는다.

학습 데이터의 범위와 상관 구조 안에서는 예측이 크게 나빠지지 않는다. 예측이 나빠지는 경우는 표본에 비해 변수가 많아 과적합되거나, 새 데이터에서 변수 사이의 관계가 달라질 때다.

## 다중공선성 탐지 방법

상관 행렬로 훑어본 뒤 VIF로 변수마다 확인하는 순서가 기본이다. 아래 코드에서 `df`는 데이터프레임, `features`는 독립 변수 이름의 목록이다.

### 상관 행렬(Correlation Matrix)

변수 간 피어슨 상관계수를 행렬로 그린다. 보통 절댓값이 0.7 이상이면 강한 상관관계로 본다.

```python
import pandas as pd
import seaborn as sns
import matplotlib.pyplot as plt

# 상관 행렬 계산
correlation_matrix = df[features].corr()

# 히트맵으로 시각화
plt.figure(figsize=(10, 8))
sns.heatmap(correlation_matrix, annot=True, cmap='coolwarm', vmin=-1, vmax=1)
plt.title('Feature Correlation Matrix')
plt.show()
```

간단하지만 두 변수 사이의 관계만 보인다. 서로 독립인 변수 5개와 그 합에 약간의 잡음을 더한 변수 1개를 만들어 계산하면, 상관계수는 최대 0.52인데 합 변수의 VIF는 61이 나온다. 상관 행렬만으로는 여러 변수가 얽힌 다중공선성을 놓친다.

### 분산팽창계수(VIF, Variance Inflation Factor)

VIF는 한 독립 변수를 나머지 독립 변수로 얼마나 잘 설명할 수 있는지 측정한다.

$$
\mathrm{VIF}(X_j) = \frac{1}{1 - R_j^2}
$$

$R_j^2$는 $X_j$를 다른 모든 독립 변수로 회귀한 모델의 결정계수다. VIF가 4면 다른 변수와 상관이 없을 때보다 계수의 분산이 4배, 표준 오차가 2배라는 뜻이다.

| VIF 값 | 다중공선성 정도 |
|--------|-----------------|
| VIF = 1 | 없음 |
| 1 < VIF < 5 | 약함 |
| 5 ≤ VIF ≤ 10 | 중간 |
| VIF > 10 | 강함 (일반적으로 문제가 될 수 있는 수준) |

구간은 관례이며 문헌마다 다르다. [Kim(2019)](https://doi.org/10.4097/kja.19087)은 VIF 5~10 초과를 다중공선성의 신호로 본다.

```python
from statsmodels.stats.outliers_influence import variance_inflation_factor
from statsmodels.tools.tools import add_constant

# VIF 계산 함수
def calculate_vif(df, features):
    X = add_constant(df[features])  # 상수항을 포함해야 한다
    vif_data = pd.DataFrame()
    vif_data["Feature"] = features
    vif_data["VIF"] = [variance_inflation_factor(X.values, i + 1)  # 0번은 상수항
                       for i in range(len(features))]
    return vif_data.sort_values("VIF", ascending=False)

# VIF 값 계산 및 출력
vif_result = calculate_vif(df, features)
print(vif_result)
```

상수항을 빼먹으면 평균이 0이 아닌 변수의 VIF가 부풀려진다. 평균이 100, 50, 20인 독립 난수 세 개로 계산하면 상수항이 있을 때는 모두 1.0이지만, 없으면 213~259가 나온다. statsmodels 0.15.0은 기본으로 표준화한 뒤 계산해(`standardize=True`) 이 문제가 드러나지 않지만, 이 옵션이 없는 버전에서는 상수항을 직접 넣어야 한다.

공차(Tolerance)는 VIF의 역수인 $1 - R_j^2$다. VIF와 같은 정보이므로 둘 중 하나만 보면 된다. 공차 0.2는 VIF 5, 공차 0.1은 VIF 10에 해당한다.

### 조건수(Condition Number)

조건수는 설계 행렬 $X$의 최대 특이값과 최소 특이값의 비율이다. $X^T X$의 최대 고유값과 최소 고유값의 비율에 제곱근을 씌운 값과 같다. 변수의 단위에 영향을 받으므로 표준화한 뒤 계산한다.

```python
import numpy as np

# 조건수 계산
X = df[features].values
X_standardized = (X - X.mean(axis=0)) / X.std(axis=0)
condition_number = np.linalg.cond(X_standardized)
print(f"Condition Number: {condition_number}")
```

| 조건수 | 다중공선성 정도 |
|--------|-----------------|
| 조건수 < 10 | 문제 없음 |
| 10 ≤ 조건수 < 30 | 약간 존재 |
| 조건수 ≥ 30 | 심각함 |

데이터 전체의 상태를 숫자 하나로 보여 주지만 어떤 변수가 문제인지는 알려 주지 않는다.

### 주성분 분석(PCA)

표준화한 데이터의 주성분 중 고유값(eigenvalue)이 0에 가까운 것이 있으면 변수 사이에 선형 관계가 있다는 신호다. 그 주성분의 계수(`pca.components_`)가 큰 변수들이 서로 얽힌 변수다.

```python
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

# 단위 차이를 없앤 뒤 PCA 적용
pca = PCA()
pca.fit(StandardScaler().fit_transform(df[features]))

# 고유값과 설명된 분산 비율 확인
eigenvalues = pca.explained_variance_
explained_variance_ratio = pca.explained_variance_ratio_

# 결과 시각화
plt.figure(figsize=(10, 6))
plt.bar(range(1, len(eigenvalues) + 1), eigenvalues)
plt.xlabel('Principal Component')
plt.ylabel('Eigenvalue')
plt.title('Scree Plot for PCA')
plt.show()
```

위 방법은 모두 선형 관계만 잡아낸다.

## 처리가 필요 없는 경우

Jim Frost의 [다중공선성 글](https://statisticsbyjim.com/regression/multicollinearity-in-regression-analysis/)은 처리 여부를 세 가지로 판단한다.

1. 심각도: 중간 정도의 다중공선성(VIF < 5)은 처리하지 않아도 될 수 있다.
2. 관심 변수의 영향: 통제 변수끼리만 얽혀 있고 관심 있는 실험 변수의 VIF가 낮으면 실험 변수의 해석에는 문제가 없다.
3. 분석 목적: 예측이 주목적이고 변수 간 관계를 해석할 필요가 없다면 처리하지 않아도 된다. 다중공선성은 계수와 p값에 영향을 주지만 적합도 통계량에는 영향을 주지 않는다.

> "일부 또는 모든 예측 변수 간에 상관관계가 있다는 사실은 일반적으로 좋은 적합도를 얻거나 평균 응답에 대한 추론이나 새로운 관측치의 예측에 영향을 미치지 않는다." -Applied Linear Statistical Models, p289, 4th Edition.

세 번째 판단은 새 데이터에서도 변수 사이의 관계가 유지된다는 전제가 있어야 성립한다.

## 다중공선성 해결 방법

| 상황 | 먼저 고려할 방법 |
|------|------------------|
| 계수를 해석해야 함 | 변수 제거, 변수 결합과 변환 |
| 다항식 항이나 상호작용 항 때문에 생김 | 중심화 |
| 예측이 목적이고 변수가 많음 | Ridge, Elastic Net, PCR, PLS |
| 고차원 데이터에서 변수를 골라야 함 | Lasso, Elastic Net |

어떤 방법을 쓰든 교차 검증으로 처리 전후의 성능을 비교한다.

### 변수 제거

1. 모든 변수의 VIF를 계산한다.
2. VIF가 가장 높은 변수 하나를 제거한다(보통 임계값 10 사용).
3. 남은 변수로 VIF를 다시 계산한다.
4. 모든 VIF가 임계값 미만이 될 때까지 반복한다.

한 번에 하나씩 제거해야 한다. 서로 얽힌 변수는 VIF가 함께 높게 나오므로, 하나만 빼도 나머지가 정상으로 돌아올 수 있다. 구현과 해석이 쉽지만 제거한 변수에 중요한 정보가 있었다면 성능이 떨어진다.

### 변수 결합과 변환

높은 상관관계를 가진 변수를 하나로 합치거나(키와 몸무게 → BMI), 비율이나 차이로 바꾼다(판매액과 비용 → 이익률). 의미 있는 변환을 찾으려면 도메인 지식이 필요하다.

### 중심화(Centering)

다항식 항이나 상호작용 항이 만든 구조적 다중공선성은 각 연속형 변수에서 평균을 뺀 뒤 항을 만들면 크게 줄어든다. 평균 10, 표준편차 2인 정규 난수 X로 계산하면 X와 X²의 VIF가 59.8에서 1.0으로 내려간다.

중심화는 모델의 적합값과 R², 최고차항의 계수와 표준 오차를 바꾸지 않는다. 바뀌는 것은 저차항의 의미다. 중심화한 모델에서 X의 계수는 X가 0일 때가 아닌 평균일 때의 기울기를 나타낸다. 따라서 중심화 뒤에 저차항의 p값이 작아졌다고 해서 모델이 더 정확해진 것은 아니다. 변수끼리의 상관에서 생긴 데이터 다중공선성은 중심화로 줄지 않는다.

### 정규화 회귀

Ridge와 Lasso는 계수의 크기에 벌점을 주어 추정값의 분산을 줄인다. 벌점은 변수의 단위에 영향을 받으므로 먼저 표준화한다.

| 특성 | Ridge 회귀 | Lasso 회귀 |
|------|------------|------------|
| 정규화 유형 | L2 정규화 (계수 제곱합에 벌점) | L1 정규화 (계수 절대값 합에 벌점) |
| 목적 함수 | min(RSS + λ·Σβⱼ²) | min(RSS + λ·Σ\|βⱼ\|) |
| 계수 영향 | 0에 가깝게 줄이지만 0으로 만들지는 않음 | 덜 중요한 변수의 계수를 0으로 만듦 |
| 변수 선택 | 없음 | 있음 |
| 상관된 변수의 처리 | 계수를 비슷한 값으로 나눔 | 일부만 선택하고 나머지는 제외. 데이터가 조금 바뀌면 선택도 바뀔 수 있음 |
| 사용 상황 | 모든 변수가 어느 정도 중요하다고 볼 때 | 불필요한 변수를 빼고 모델을 단순화할 때 |

Elastic Net은 두 벌점을 함께 쓴다. 목적 함수는 min(RSS + λ₁·Σ|βⱼ| + λ₂·Σβⱼ²)이다. 변수 수가 표본 수보다 많거나 상관관계가 높은 변수 그룹이 있을 때 Lasso보다 안정적이다.

### 차원 축소

주성분 회귀(PCR)는 변수를 서로 상관이 없는 주성분으로 바꾼 뒤 회귀에 쓴다. 주성분은 종속 변수를 보지 않고 정해지므로, 분산이 작아 버린 주성분에 예측에 필요한 정보가 있을 수 있다. 부분 최소 제곱법(PLS)은 종속 변수 정보까지 반영해 성분을 뽑아 PCR보다 예측 성능이 나은 경우가 많다. 둘 다 성분이 원래 변수의 조합이라 해석하기 어렵다. 주성분 분석 자체는 [[차원 축소 (Dimensionality Reduction) 기법|차원 축소 기법]] 글에서 다룬다.

## 시계열 데이터의 다중공선성

시계열에서는 자기상관(autocorrelation) 때문에 시차 변수끼리, 계절성 때문에 주기가 같은 변수끼리 상관이 높아진다. 차분화(differencing)로 추세를 없애고, ACF/PACF를 보고 시차 변수를 고르고, 계절성을 조정하거나 계절 더미 변수를 쓴다.

### 공정 시계열 데이터(RTIS)에 적용하는 순서

RTIS(Real-Time Information System) 공정 데이터는 물리적으로 연관된 공정을 여러 센서로 측정하므로 다중공선성이 높다. 센서를 거르고, 진단하고, 대표 센서를 고르는 순서로 처리한다.

1. 데이터 품질 평가: 결측치 비율이 낮고 물리적으로 타당한 범위의 값을 내는 센서를 고른다. 변동이 지나치게 작거나 큰 센서는 오작동을 의심한다.
2. 다중공선성 진단: 상관 행렬과 VIF를 본다. 공정 단계 사이에 시간 지연이 있으면 시차 상관관계(lagged correlation)도 확인한다. 그랜저 인과성 검정은 한 센서의 과거 값이 다른 센서의 예측에 도움이 되는지 알려 주며, 물리적 인과관계를 증명하지는 않는다.
3. 변수 축소: 공정에 꼭 필요한 센서는 남기고, 아래 표의 방법으로 나머지를 줄인다.
4. 모델 검증: 시간 순서를 지키는 교차 검증을 쓰고, 일부 센서가 고장 난 상황에서도 성능이 유지되는지 확인한다.

| 접근법 | 설명 | 적용 상황 |
|--------|------|-----------|
| 도메인 지식 기반 그룹화 | 물리적 원리에 따라 센서 그룹화 (온도, 압력, 유량 등) | 공정에 대한 전문 지식이 있을 때 |
| 클러스터링 기반 대표 센서 선택 | 상관관계 높은 센서 클러스터에서 대표 센서 선택 | 센서 간 관계가 명확하지 않을 때 |
| Lasso 기반 변수 선택 | Lasso 회귀로 중요 센서 자동 선택 | 예측 성능이 중요할 때 |
| 시간 지연 특성 활용 | 공정 흐름에 따른 시간 지연 적용 | 공정 단계 간 시간 지연이 있을 때 |

## 추천 자료

- James, G., Witten, D., Hastie, T., & Tibshirani, R. (2013). *An Introduction to Statistical Learning*. Springer.
- Kutner, M. H., Nachtsheim, C. J., Neter, J., & Li, W. (2005). *Applied Linear Statistical Models*.
- Kuhn, M., & Johnson, K. (2013). *Applied Predictive Modeling*. Springer.
- Hastie, T., Tibshirani, R., & Friedman, J. (2009). *The Elements of Statistical Learning*. Springer.
- Frost, J. "Multicollinearity in Regression Analysis: Problems, Detection, and Solutions"
- Kim, J. H. (2019). Multicollinearity and misleading statistical results. Korean Journal of Anesthesiology, 72(6), 558-569.
- Salmerón-Gómez, R., Garćıa-Garćıa, C. B., & Garćıa-Pérez, J. (2020). Overcoming the inconsistences of the variance inflation factor: a redefined VIF and a test to detect statistical troubling multicollinearity.
