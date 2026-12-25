---
title: Tensorflow Deep-Learning Computer-Vision Guide Notes 1
date: 2022-07-25
tags:
- deep-learning
- computer-vision
- tensorflow
- object-detection
- segmentation
draft: false
enableToc: true
description: "객체 탐지(Object Detection)와 세그멘테이션(Segmentation)의 기본 개념, 모델 구성 요소, 구현 도구를 정리한 글이다."
summary: "컴퓨터 비전 작업은 이미지 분류, 위치 추정, 객체 탐지, 세그멘테이션 순으로 출력이 세밀해진다. 객체 탐지 모델은 영역 제안 단계가 있는지에 따라 Two-stage와 One-stage로 나뉜다. 두 방식의 차이와 Backbone, Neck, Head 구조, 구현 도구, 객체 탐지가 어려운 이유를 정리했다."
published: 2022-07-25
modified: 2026-12-26
---
객체 탐지(Object Detection)는 이미지에서 여러 객체의 위치와 종류를 함께 찾는 작업이다. 모델은 객체가 있을 만한 영역을 먼저 고르는지에 따라 Two-stage와 One-stage로 나뉘며, 대체로 앞쪽은 정확도가, 뒤쪽은 속도가 유리하다. 이 글은 객체 탐지와 세그멘테이션(Segmentation)의 개념, 모델의 구성 요소, 구현 도구를 정리한다. 영역 제안과 R-CNN, YOLO의 동작은 [[Tensorflow Deep-Learning Computer-Vision Guide Notes 2|Part 2]]에서 다룬다.

딥러닝 기반 컴퓨터 비전은 2012년 CNN 모델인 [AlexNet](https://proceedings.neurips.cc/paper/2012/hash/c399862d3b9d6b76c8436e924a68c45b-Abstract.html)이 이미지 분류 대회 ILSVRC(ImageNet)에서 우승한 뒤 빠르게 발전했다.

## 분류에서 세그멘테이션까지

```mermaid
flowchart TB
    A["이미지 분류<br/>무엇이 있는지"] --> B["위치 추정<br/>객체 하나와 박스"]
    B --> C["객체 탐지<br/>여러 객체와 박스"]
    C --> D["세그멘테이션<br/>픽셀 단위 구분"]
```

| 작업 | 출력 |
|------|------|
| 이미지 분류(Classification) | 이미지에 무엇이 있는지 나타내는 클래스 |
| 위치 추정(Localization) | 객체 하나의 클래스와 bounding box |
| 객체 탐지(Detection) | 여러 객체의 클래스와 각각의 bounding box |
| 세그멘테이션(Segmentation) | 픽셀마다의 클래스나 객체 영역 |

## One-stage와 Two-stage detector

Two-stage detector는 객체가 있을 만한 위치(Region Proposal)를 먼저 찾고, 그 영역의 클래스와 박스를 예측한다. R-CNN, Fast R-CNN, Faster R-CNN, Mask R-CNN이 여기에 속한다. 정확도가 높지만 느려서 실시간 비디오 처리에 제약이 있다.

One-stage detector는 영역 제안 없이 한 번에 예측해 실시간 처리에 유리하다.

- YOLO(You Only Look Once): 2015년에 나온 실시간 객체 탐지 모델
- SSD(Single Shot Detector): 크기가 다른 여러 특징 맵에서 예측해 다양한 크기의 객체를 탐지
- RetinaNet: Focal Loss로 배경과 객체의 클래스 불균형을 완화
- EfficientDet: 적은 연산량으로 높은 정확도를 내도록 설계

## 객체 탐지 모델의 구성 요소

일반적인 모델은 세 부분으로 이뤄진다. Two-stage 모델에는 여기에 Selective Search나 RPN(Region Proposal Network) 같은 영역 제안 단계가 추가된다.

```mermaid
flowchart TB
    I["입력 이미지"] --> B["Backbone<br/>특징 추출 (ResNet, VGG)"]
    B --> N["Neck<br/>여러 크기의 특징 결합 (FPN)"]
    N --> H["Head"]
    H --> C["클래스 분류"]
    H --> R["경계 상자 회귀"]
```

예측과 평가에는 다음 개념을 쓴다.

- Anchor box: 크기와 비율을 미리 정해 둔 박스. 모델은 여기에서 얼마나 벗어났는지를 예측한다. 쓰지 않는 모델도 있다.
- IoU(Intersection over Union): 예측 박스와 실제 박스가 겹치는 정도
- NMS(Non-Maximum Suppression): 같은 객체를 가리키는 중복 박스를 제거하는 후처리
- mAP(mean Average Precision): 클래스별 평균 정밀도(AP)의 평균

## 객체 탐지가 어려운 이유

- 분류와 위치 회귀를 함께 학습해야 해서 손실 함수와 모델 설계가 복잡하다.
- 크기와 형태가 다른 객체를 동시에 찾아야 한다.
- 자율주행이나 로봇 비전에서는 정확도와 함께 처리 속도도 확보해야 한다.
- 객체가 이미지에서 차지하는 비중이 작거나, 배경이 복잡하고 조명이 바뀌는 경우가 많다.
- 박스까지 표시한 학습 데이터를 모으기 어렵다. MS COCO(80개 클래스), Google [Open Images](https://storage.googleapis.com/openimages/web/factsfigures_v7.html)(박스 기준 600개 클래스) 같은 공개 데이터가 있지만, 새로운 도메인에는 데이터셋을 따로 구축해야 한다.

## 구현 도구

| 도구 | 용도 |
|------|------|
| MMDetection | 여러 객체 탐지 알고리즘을 모은 오픈소스 프레임워크 |
| Ultralytics YOLO V3 | 실시간 객체 탐지용 YOLO 구현체 |
| AutoML EfficientDet | 구글의 EfficientDet 구현체 |
| OpenCV | 범용 컴퓨터 비전 라이브러리 |
| TensorFlow Hub | 사전 훈련된 모델을 불러오는 TensorFlow 라이브러리 |

실습은 GPU를 쓸 수 있는 Colab이나 Kaggle Kernel에서 하면 편리하다.

2026년 12월 기준으로 두 도구의 상태가 바뀌었다. EfficientDet이 있는 [google/automl](https://github.com/google/automl) 저장소는 보관(archived) 상태이고, TensorFlow Hub의 모델은 [Kaggle Models로 옮겨졌다](https://github.com/tensorflow/hub).
