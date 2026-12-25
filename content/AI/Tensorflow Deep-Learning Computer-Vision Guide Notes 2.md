---
title: Tensorflow Deep-Learning Computer-Vision Guide Notes 2
date: 2022-08-11
tags:
- deep-learning
- computer-vision
- tensorflow
- object-detection
- localization
- region-proposal
draft: false
enableToc: true
description: "객체 위치 찾기(Localization)와 객체 탐지(Object Detection)의 차이, Region Proposal, R-CNN 계열과 YOLO의 동작을 정리한 글이다."
summary: "객체가 하나면 분류와 Bounding Box 회귀로 충분하지만, 여러 개면 객체가 있을 만한 위치부터 정해야 한다. 슬라이딩 윈도우에서 Selective Search, RPN, YOLO로 이어지며 이 비용이 어떻게 줄었는지 논문의 속도 수치와 함께 정리하고, IoU와 mAP 같은 평가 지표를 설명한다."
published: 2022-08-11
modified: 2026-12-26
---
이미지에 객체가 하나뿐이면 클래스와 박스 하나를 예측하면 된다. 객체가 몇 개인지 모르면 어디를 볼지부터 정해야 하고, 이 비용을 줄이는 과정이 R-CNN에서 YOLO까지의 변화다. 객체 탐지의 기본 개념과 모델 구성 요소는 [[Tensorflow Deep-Learning Computer-Vision Guide Notes 1|이전 글]]에 정리했다.

## 객체 위치 찾기(Object Localization)

객체 위치 찾기는 이미지에 주요 객체가 하나 있을 때 위치와 클래스를 함께 예측한다. 특징 맵을 FC Layer(Fully Connected Layer)에 넣어 클래스 분류와 Bounding Box 회귀를 동시에 학습한다.

<br>
<p align="center">
<img width="827" alt="특징 맵에서 클래스 점수와 Bounding Box 좌표를 함께 예측하는 과정" src="https://user-images.githubusercontent.com/99532836/184108231-3712ea60-416d-4895-bf35-b3de4aca67f9.png">
</p>
<br>

Class Confidence Score는 예측한 객체가 특정 클래스에 속할 확률이다. 자동차일 확률 0.9처럼 나타낸다.

정답 위치는 Annotation 파일에 담는다. 박스의 꼭지점 좌표를 저장하는 형식이 많고, YOLO 형식은 박스의 중심점 좌표와 너비, 높이를 쓴다. 형식을 섞으면 박스가 엉뚱한 곳에 놓이므로 학습 전에 확인한다.

## 객체 탐지와 Region Proposal

객체 탐지(Object Detection)는 이미지에 있는 여러 객체를 찾고 분류한다. 개수가 정해지지 않아 박스 하나를 회귀하는 방식으로는 풀 수 없다. Two-stage 모델은 객체가 있을 만한 위치를 먼저 제안(Region Proposal)하고 그 영역을 분류한다.

### 슬라이딩 윈도우

가장 단순한 방법은 윈도우를 왼쪽 위에서 오른쪽 아래까지 옮기며 영역마다 객체가 있는지 확인하는 것이다. 모든 위치를 살펴야 해서 오래 걸리고, 윈도우와 객체의 크기나 비율이 다르면 놓치기 쉽다. 크기와 비율을 늘리면 계산량도 그만큼 늘어난다.

선택적 검색(Selective Search)은 색이나 질감이 비슷한 영역을 합쳐 가며 후보를 만들어 확인할 영역의 수를 줄인다.

## R-CNN 계열

| 모델 | 영역 제안 | 특징 추출 | 속도 |
|------|-----------|-----------|------|
| [R-CNN](https://arxiv.org/abs/1311.2524) | 선택적 검색으로 약 2,000개 | 영역마다 크기를 맞춰 CNN을 따로 실행 | 느림 |
| [Fast R-CNN](https://arxiv.org/abs/1504.08083) | 선택적 검색 | 이미지 전체에 CNN을 한 번 실행하고 RoI(Region of Interest) 풀링으로 영역별 특징을 추출 | VGG16 기준 R-CNN보다 테스트 146배, 학습 9배 빠름 |
| [Faster R-CNN](https://arxiv.org/abs/1506.01497) | RPN(Region Proposal Network) | 영역 제안과 탐지가 특징 맵을 공유 | VGG16 기준 이미지당 1,830ms에서 198ms로 단축 |

Fast R-CNN의 146배는 영역 제안에 걸리는 시간을 뺀 값이다. 탐지가 빨라지자 선택적 검색이 병목이 됐고, Faster R-CNN은 이를 신경망인 RPN으로 바꿔 전체 시간을 약 9분의 1로 줄였다.

## YOLO(You Only Look Once)

[YOLO](https://arxiv.org/abs/1506.02640)는 영역 제안 단계를 없앴다. 이미지를 고정된 크기의 그리드로 나누고, 단일 네트워크가 셀마다 경계 상자와 클래스 확률을 한 번에 예측한다. 첫 논문의 속도는 기본 모델이 45 FPS, Fast YOLO가 155 FPS다. 이미지 전체를 보고 예측하므로 배경을 객체로 잘못 잡는 일이 적지만, 작은 객체 탐지에는 상대적으로 취약하다.

아래는 Keras로 변환한 YOLO v3 가중치(`yolov3.h5`)가 있을 때 예측까지 실행하는 코드의 뼈대다.

```python
# YOLO v3 구현 예시 (TensorFlow)
from tensorflow.keras.models import load_model
import cv2
import numpy as np

# 모델 로드 (가중치 파일은 직접 준비해야 한다)
model = load_model('yolov3.h5')

# 이미지 전처리
def preprocess_image(img_path, img_size=416):
    image = cv2.imread(img_path)
    image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)  # OpenCV는 BGR로 읽는다
    image = cv2.resize(image, (img_size, img_size))
    image = image / 255.0  # 정규화
    image = np.expand_dims(image, axis=0)
    return image

# 디코딩 전의 원시 예측을 반환
def predict_raw(image):
    return model.predict(image)
```

반환값은 바로 쓸 수 있는 박스가 아닌 그리드별 원시 예측이다. 앵커를 기준으로 좌표를 복원(디코딩)하고, 신뢰도가 낮은 박스를 버린 뒤, NMS로 중복 박스를 제거해야 최종 결과가 된다.

## 평가 지표

- IoU(Intersection over Union): 예측 박스와 실제 박스가 겹치는 영역을 합집합 영역으로 나눈 값이다. 일반적으로 0.5 이상이면 올바른 탐지로 본다.
- mAP(mean Average Precision): Precision-Recall 곡선 아래 면적인 AP를 클래스별로 구해 평균한 값이다. COCO는 IoU 임계값을 0.5부터 0.95까지 0.05씩 바꿔 구한 값을 다시 평균한다.
- FPS(Frames Per Second): 초당 처리하는 프레임 수다. YOLO 같은 One-stage detector가 일반적으로 높다. 하드웨어와 입력 크기에 따라 달라지므로 조건이 같을 때만 비교한다.
