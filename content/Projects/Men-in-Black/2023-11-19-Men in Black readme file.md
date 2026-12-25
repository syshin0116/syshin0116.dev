---
title: Men in Black - 도로 교통 법규 위반 차량 자동 감지 시스템
date: 2023-11-19
tags:
- project
- computer-vision
- yolo
- ocr
- depth-estimation
- traffic-violation
- SeSAC
draft: false
enableToc: true
description: "블랙박스 영상에서 교통 법규 위반 차량을 자동으로 감지하는 Men in Black 팀 프로젝트의 구성, 데이터셋, 결과를 정리한 README이다."
summary: "운전 중 발견한 법규 위반 차량을 바로 신고하기 어려운 문제를 풀기 위한 팀 프로젝트이다. 차선 위반 탐지, 신호등 인식, 번호판 인식, 단안 거리 추정으로 나눠 개발했다. 각 부분의 모델과 학습 설정, 사용한 데이터셋, 결과 영상과 번호판 인식에서 겪은 한계를 담았다."
published: 2023-11-19
modified: 2026-12-26
---
주요 도로에서의 끼어들기 같은 교통 법규 위반은 많은 운전자에게 불편과 위험을 준다. 그러나 주행 중에는 신고하기 어려워 미루다가 결국 하지 않는 경우가 많다. Men in Black은 영상에서 교통 법규 위반을 자동으로 탐지하고 분류하는 모델을 개발한 팀 프로젝트다. 자동 신고 기능까지 포함해 안전하고 공정한 도로 환경을 만드는 데 기여하고자 했다.

기획 단계의 목표와 데이터 조사는 [[2023-10-29-차량 블랙박스 영상속 도로 교통 법규 위반 차량 감지|초기 기획 문서]]에 있다.

## 1. 모델 구조

프로젝트는 차선 위반 탐지, 신호등 인식, 번호판 인식, 거리 추정의 네 부분으로 나뉜다.

![차선 위반, 신호등, 번호판, 거리 측정으로 나뉜 프로젝트 구성](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/09883330-4bb9-4651-9688-28010e4458c9)

![각 모델을 연결한 전체 구조](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/9f171f80-f9a8-4ffc-8ff1-b17b0f7967dd)

## 2. 결과

### Line Violation Detection

![차선 위반 탐지 결과 영상](https://i.imgur.com/Y0zF3xK.gif)

### Traffic Light Recognition

![신호등 인식 결과 영상](https://i.imgur.com/l8Pfqdw.gif)

### License Plate Recognition

![번호판 인식 결과 영상](https://i.imgur.com/hGnGJXv.gif)

![번호판 감지와 인식 결과를 표시한 영상](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/99532836/78355fa4-4104-4a43-a21f-9ab55822a435)

### Monocular Depth Estimation

![단안 깊이 추정 결과 영상](https://i.imgur.com/tZfKRJr.gif)

## 3. 프로젝트 구성 및 담당자

### [Line Violation Detection](https://github.com/SeSAC-Men-in-Black/Men-in-Black/tree/074ad63391bab45290966de5b0f9d747f9a252ae/Line%20violation%20detection) by [진한별](https://github.com/Moonbyeol)

차량 인식, 차선 인식, 위반 탐지 순서로 진행한다.

<details>
<summary>모델 구성과 클래스 자세히 보기</summary>

| 모델 | Detection Model | BackBone | Loss function | Optimizer | lr 초기값 |
|------|-----------------|----------|---------------|-----------|-----------|
| 차량 인식 | Mask R-CNN | ResNet101 (사전학습 `torchvision://resnet101`) | SeesawLoss | SGD | 1e-6 |
| 차선 인식 | FCN(Fully Convolutional Network) | ResNet50 | FocalLoss | Adam | 0.001 |
| 위반 탐지 | ResNet18 | | CrossEntropyLoss | SGD | 0.001 |

#### 클래스 분류

| 모델 | 클래스 | 개수 |
|------|--------|------|
| 차량 인식 | 이륜차(vehicle_bike) | 10066 |
| 차량 인식 | 버스(vehicle_bus) | 75198 |
| 차량 인식 | 승용차(vehicle_car) | 232013 |
| 차량 인식 | 트럭(vehicle_truck) | 28905 |
| 차선 인식, 색상별 | 청색(lane_blue) | 133654 |
| 차선 인식, 색상별 | 갓길차선(lane_shoulder) | 55639 |
| 차선 인식, 색상별 | 흰색(lane_white) | 128181 |
| 차선 인식, 색상별 | 황색(lane_yellow) | 29554 |
| 차선 인식, 타입별 | 1줄 점선(single_dashed) | 78953 |
| 차선 인식, 타입별 | 1줄 실선(single_solid) | 181342 |
| 차선 인식, 타입별 | 2줄 실선(double_solid) | 84914 |
| 차선 인식, 타입별 | 좌점선_우실선(left_dashed_double) | 1095 |
| 차선 인식, 타입별 | 좌실선_우점선(right_dashed_double) | 724 |
| 위반 탐지 | 정상(normal) | 197618 |
| 위반 탐지 | 위험(danger) | 31229 |
| 위반 탐지 | 위반(violation) | 117335 |

#### 위반 탐지 과정

각 단계의 이미지는 원본, 차량과 차선 분할, 판정 결과 순이다.

정상:

![정상 사례의 원본 이미지](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/2e074200-ff13-47c8-9781-ea10440611ae)

![정상 사례의 차량과 차선 분할 결과](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/a0ce2c45-06a2-4d8b-a9a9-1856df83fd89)

![정상으로 판정한 결과](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/8fc3ccee-c625-48f9-a12c-6e77046a8507)

위험:

![위험 사례의 원본 이미지](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/7d8d9cea-9e1d-4f7b-8391-93abd1474d1b)

![위험 사례의 차량과 차선 분할 결과](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/f463b8a0-07ad-4f24-b5fb-65cd146aa369)

![위험으로 판정한 결과](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/4e0f5535-8d59-4045-87c9-d13ea7040ba2)

위반:

![위반 사례의 원본 이미지](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/139735ea-e164-4e1f-9834-fd0bec7cd076)

![위반 사례의 차량과 차선 분할 결과](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/8cc27f2e-a4d5-484e-b559-e01796cd88c3)

![위반으로 판정한 결과](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140053617/1c059bb2-0456-4fd9-bcd8-7a576c1e315c)

</details>

### [Traffic Light Recognition](https://github.com/SeSAC-Men-in-Black/Men-in-Black/tree/main/Traffic-Light-Recognition) by [최우석](https://github.com/Wangws1004)

모델과 학습 과정은 위 링크의 저장소에 있다.

### [License Plate Recognition](https://github.com/SeSAC-Men-in-Black/Men-in-Black/tree/main/Automatic%20License%20Plate%20Recognition) by [신승엽](https://github.com/syshin0116)

차량을 찾아 추적하고, 차량 안에서 번호판을 찾은 뒤 글자를 읽는다.

```mermaid
flowchart TB
    A["블랙박스 영상"] --> B["차량 감지<br/>YOLOv8n, YOLOv8m"]
    B --> C["차량 추적<br/>SORT"]
    C --> D["번호판 감지<br/>YOLOv8m"]
    D --> E["번호판 전처리"]
    E --> F["글자 인식<br/>EasyOCR"]
```

블랙박스 영상에서 차량과 번호판은 잘 감지됐지만 화질이 낮아 OCR이 어려웠고, 차량의 상대 속도가 빠를수록 더 그랬다. YOLOv8의 추적 기능도 초기에 시도했으나 SORT보다 결과가 나쁘고 오래 걸렸다.

개선할 점은 다음과 같다.

- 여러 객체 감지 모델 비교
- 여러 OCR 모델 비교(TesseractOCR, PaddleOCR)
- 감지와 인식 성능을 높이기 위한 영상 화질 개선
- Segmentation 시도

<details>
<summary>학습 설정과 전처리 자세히 보기</summary>

#### 차량 감지(Vehicle Detection)와 추적(Object Tracking)

- 모델: YOLOv8n, YOLOv8m
- 데이터셋: COCO Dataset
- 클래스: Car, Motorcycle, Bus, Truck
- 추적: [SORT](https://github.com/abewley/sort). 비디오에서 여러 객체의 2D 위치를 실시간으로 추적하는 알고리즘

![YOLOv8 모델 구조](https://i.imgur.com/eFgToyo.png)

#### 번호판 감지(License Plate Detection)

- 모델: YOLOv8m 50 epoch, 120 epoch
- 데이터셋: 아래 데이터셋 절의 Roboflow License Plate Recognition
- 이미지 크기: 학습 640, 검증 640
- optimizer: SGD(lr=0.01, momentum=0.9) with parameter groups 77 weight(decay=0.0), 84 weight(decay=0.0005), 83 bias(decay=0.0)

하이퍼파라미터:

`task=detect, mode=train, model=yolov8m.pt, data=/content/License_plate_recognition/dataset/License-Plate-Recognition-4/data.yaml, epochs=500, patience=50, batch=16, imgsz=640, save=True, save_period=-1, cache=False, device=None, workers=8, project=license_plate_detection_yolov8m, name=None, exist_ok=False, pretrained=True, optimizer=auto, verbose=True, seed=0, deterministic=True, single_cls=False, rect=False, cos_lr=False, close_mosaic=10, resume=False, amp=True, fraction=1.0, profile=False, freeze=None, overlap_mask=True, mask_ratio=4, dropout=0.0, val=True, split=val, save_json=False, save_hybrid=False, conf=None, iou=0.7, max_det=300, half=False, dnn=False, plots=True, source=None, show=False, save_txt=False, save_conf=False, save_crop=False, show_labels=True, show_conf=True, vid_stride=1, stream_buffer=False, line_width=None, visualize=False, augment=False, agnostic_nms=False, classes=None, retina_masks=False, boxes=True, format=torchscript, keras=False, optimize=False, int8=False, dynamic=False, simplify=False, opset=None, workspace=4, nms=False, lr0=0.01, lrf=0.01, momentum=0.937, weight_decay=0.0005, warmup_epochs=3.0, warmup_momentum=0.8, warmup_bias_lr=0.1, box=7.5, cls=0.5, dfl=1.5, pose=12.0, kobj=1.0, label_smoothing=0.0, nbs=64, hsv_h=0.015, hsv_s=0.7, hsv_v=0.4, degrees=0.0, translate=0.1, scale=0.5, shear=0.0, perspective=0.0, flipud=0.0, fliplr=0.5, mosaic=1.0, mixup=0.0, copy_paste=0.0, cfg=None, tracker=botsort.yaml, save_dir=license_plate_detection_yolov8m/train`

모델 요약:

`from n params module arguments 0 -1 1 1392 ultralytics.nn.modules.conv.Conv [3, 48, 3, 2] 1 -1 1 41664 ultralytics.nn.modules.conv.Conv [48, 96, 3, 2] 2 -1 2 111360 ultralytics.nn.modules.block.C2f [96, 96, 2, True] 3 -1 1 166272 ultralytics.nn.modules.conv.Conv [96, 192, 3, 2] 4 -1 4 813312 ultralytics.nn.modules.block.C2f [192, 192, 4, True] 5 -1 1 664320 ultralytics.nn.modules.conv.Conv [192, 384, 3, 2] 6 -1 4 3248640 ultralytics.nn.modules.block.C2f [384, 384, 4, True] 7 -1 1 1991808 ultralytics.nn.modules.conv.Conv [384, 576, 3, 2] 8 -1 2 3985920 ultralytics.nn.modules.block.C2f [576, 576, 2, True] 9 -1 1 831168 ultralytics.nn.modules.block.SPPF [576, 576, 5] 10 -1 1 0 torch.nn.modules.upsampling.Upsample [None, 2, 'nearest'] 11 [-1, 6] 1 0 ultralytics.nn.modules.conv.Concat [1] 12 -1 2 1993728 ultralytics.nn.modules.block.C2f [960, 384, 2] 13 -1 1 0 torch.nn.modules.upsampling.Upsample [None, 2, 'nearest'] 14 [-1, 4] 1 0 ultralytics.nn.modules.conv.Concat [1] 15 -1 2 517632 ultralytics.nn.modules.block.C2f [576, 192, 2] 16 -1 1 332160 ultralytics.nn.modules.conv.Conv [192, 192, 3, 2] 17 [-1, 12] 1 0 ultralytics.nn.modules.conv.Concat [1] 18 -1 2 1846272 ultralytics.nn.modules.block.C2f [576, 384, 2] 19 -1 1 1327872 ultralytics.nn.modules.conv.Conv [384, 384, 3, 2] 20 [-1, 9] 1 0 ultralytics.nn.modules.conv.Concat [1] 21 -1 2 4207104 ultralytics.nn.modules.block.C2f [960, 576, 2] 22 [15, 18, 21] 1 3776275 ultralytics.nn.modules.head.Detect [1, [192, 384, 576]] Model summary: 295 layers, 25856899 parameters, 25856883 gradients`

W&B 기록:

![검증 손실 그래프](https://i.imgur.com/wKFGARx.png)

![학습률 그래프](https://i.imgur.com/ZwzZCZh.png)

![학습 손실 그래프](https://i.imgur.com/iGsTw9O.png)

![번호판 학습 배치 예시 1](https://i.imgur.com/AKzo4Tz.png)

![번호판 학습 배치 예시 2](https://i.imgur.com/UKG85j0.png)

![mAP, 정밀도, 재현율 그래프](https://i.imgur.com/1B8dgOW.png)

![400여 step까지 기록된 학습 지표 그래프 1](https://i.imgur.com/Ml5ZYbH.png)

![400여 step까지 기록된 학습 지표 그래프 2](https://i.imgur.com/p7nY8Mx.png)

#### OCR(Optical Character Recognition)

EasyOCR에 넣기 전에 다음 전처리를 거친다.

1. Grayscale 변환: 색 정보를 없애 처리를 빠르게 하고 밝기에 집중한다.
2. CLAHE(Contrast Limited Adaptive Histogram Equalization): 대비를 높여 세부를 뚜렷하게 한다. 조명이 일정하지 않을 때 유용하다.
3. Gaussian Blur: 노이즈를 줄여 다음 단계에서 잘못된 윤곽선이 잡히는 것을 막는다.
4. Canny Edge Detection: 번호판의 경계를 찾기 위해 윤곽선을 검출한다.
5. 윤곽 검출과 원근 변환: 번호판으로 볼 수 있는 사각형 윤곽을 찾으면 정면에서 본 모습으로 바꾼다.

원본 이미지:

![전처리 전 원본 이미지](https://i.imgur.com/63v2mMO.png)

감지한 차량:

![원본에서 잘라 낸 차량 이미지](https://i.imgur.com/50zAgWN.png)

Grayscale:

![Grayscale로 변환한 이미지](https://i.imgur.com/3h2XYY4.png)

CLAHE:

![CLAHE를 적용한 이미지](https://i.imgur.com/Nt70a3p.png)

Gaussian Blur:

![Gaussian Blur를 적용한 이미지](https://i.imgur.com/I0Cg8wH.png)

Canny Edge Detection:

![Canny로 윤곽선을 검출한 이미지](https://i.imgur.com/vEbTsXy.png)

</details>

### [Monocular Depth Estimation](https://github.com/syshin0116/Men-in-Black/tree/main/Monocular%20Depth%20Estimation)

카메라 한 대로 거리를 추정하는 방법을 나눠 조사했다. 관련 논문은 [[2023-12-05-MiDas v3|MiDaS v3.1]]과 [[2023-12-19-ZoeDepth|ZoeDepth]] 글에 정리했다.

- [ZoeDepth](https://github.com/syshin0116/Men-in-Black/tree/main/Monocular%20Depth%20Estimation/ZoeDepth) by [신승엽](https://github.com/syshin0116)
- [VDE](https://github.com/syshin0116/Men-in-Black/tree/main/Monocular%20Depth%20Estimation/VDE) by [진한별](https://github.com/Moonbyeol)
- [MonoDepth2](https://github.com/syshin0116/Men-in-Black/tree/main/Monocular%20Depth%20Estimation/MonoDepth2) by [이현지](https://github.com/FrontHeadNULL)
- [End-to-end-Learning](https://github.com/syshin0116/Men-in-Black/tree/main/Monocular%20Depth%20Estimation/End-to-end-Learning) by [최우석](https://github.com/Wangws1004)

## 4. 데이터셋

### [COCO Dataset](https://cocodataset.org/#home)

- 이미지 330K장(라벨링된 이미지 200K장 이상)
- 객체 인스턴스 1.5 million개, 객체 카테고리 80개
- 사용한 클래스: Car, Motorcycle, Bus, Truck

![COCO 데이터셋 이미지 예시](https://i.imgur.com/X6FioAe.png)

### [\[Roboflow\]License Plate Recognition Object Detection Dataset (v4, resized640_aug3x-ACCURATE)](https://universe.roboflow.com/roboflow-universe-projects/license-plate-recognition-rxg4e/dataset/4)

이미지 24242장이며, 다음 데이터 증강(Augmentation)이 적용돼 있다.

| 증강 | 범위 |
|------|------|
| Flip | Horizontal |
| Crop | 0% Minimum Zoom, 15% Maximum Zoom |
| Rotation | Between -10° and +10° |
| Shear | ±2° Horizontal, ±2° Vertical |
| Grayscale | Apply to 10% of images |
| Hue | Between -15° and +15° |
| Saturation | Between -15% and +15% |
| Brightness | Between -15% and +15% |
| Exposure | Between -15% and +15% |
| Blur | Up to 0.5px |
| Cutout | 5 boxes with 2% size each |

![Roboflow 번호판 데이터셋 구성](https://i.imgur.com/CqP6mNG.png)

### [\[AIHUB\]차로 위반 영상 데이터](https://aihub.or.kr/aihubdata/data/view.do?currMenu=115&topMenu=100&aihubDataSe=data&dataSetSn=628)

- 800,000장 이미지
- 원시 데이터: MP4 동영상 클립, FHD 해상도, 초당 5 프레임
- 원천 데이터: 이미지를 추출해 비식별화한 JPG, FHD 해상도. 사람 얼굴, 자동차 번호판, 개인 전화번호 등을 비식별화 처리

![AI Hub 차로 위반 영상 데이터의 통계표](https://i.imgur.com/8PRmusV.png)

## 5. 사용 툴

| 분류 | 기술 |
|------|------|
| 개발 | ![Python](https://img.shields.io/badge/python-3670A0?style=for-the-badge&logo=python&logoColor=ffdd54) ![PyTorch](https://img.shields.io/badge/PyTorch-%23EE4C2C.svg?style=for-the-badge&logo=PyTorch&logoColor=white) ![PyCharm](https://img.shields.io/badge/pycharm-143?style=for-the-badge&logo=pycharm&logoColor=black&color=black&labelColor=green) ![Jupyter Notebook](https://img.shields.io/badge/jupyter-%23FA0F00.svg?style=for-the-badge&logo=jupyter&logoColor=white) ![OpenCV](https://img.shields.io/badge/opencv-%23white.svg?style=for-the-badge&logo=opencv&logoColor=white) ![TensorFlow](https://img.shields.io/badge/TensorFlow-%23FF6F00.svg?style=for-the-badge&logo=TensorFlow&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi) |
| 환경 | ![nVIDIA](https://img.shields.io/badge/nVIDIA-%2376B900.svg?style=for-the-badge&logo=nVIDIA&logoColor=white) ![Anaconda](https://img.shields.io/badge/Anaconda-%2344A833.svg?style=for-the-badge&logo=anaconda&logoColor=white) ![Ubuntu](https://img.shields.io/badge/Ubuntu-E95420?style=for-the-badge&logo=ubuntu&logoColor=white) ![AWS](https://img.shields.io/badge/AWS-%23FF9900.svg?style=for-the-badge&logo=amazon-aws&logoColor=white) |
| 협업 | ![Notion](https://img.shields.io/badge/Notion-%23000000.svg?style=for-the-badge&logo=notion&logoColor=white) ![Git](https://img.shields.io/badge/git-%23F05033.svg?style=for-the-badge&logo=git&logoColor=white) ![GitHub](https://img.shields.io/badge/github-%23121011.svg?style=for-the-badge&logo=github&logoColor=white) ![Slack](https://img.shields.io/badge/Slack-4A154B?style=for-the-badge&logo=slack&logoColor=white) ![Jira](https://img.shields.io/badge/jira-%230A0FFF.svg?style=for-the-badge&logo=jira&logoColor=white) |

## 6. 프로젝트 일정

![Jira로 관리한 프로젝트 일정](https://i.imgur.com/35Cr1cR.png)

![작업별 진행률을 표시한 간트 차트](https://github.com/SeSAC-Men-in-Black/Men-in-Black/assets/140369529/0c31325c-acec-4954-a768-e079714aa469)

## 7. 참고 문헌

- Bhat, Shariq Farooq, et al. “Zoedepth: Zero-Shot Transfer by Combining Relative and Metric Depth.” arXiv.Org, 23 Feb. 2023, arxiv.org/abs/2302.12288.
- Birkl, Reiner, et al. “Midas V3.1 -- a Model Zoo for Robust Monocular Relative Depth Estimation.” arXiv.Org, 26 July 2023, arxiv.org/abs/2307.14460.
- Godard, Clément, et al. “Digging into Self-Supervised Monocular Depth Estimation.” arXiv.Org, 17 Aug. 2019, arxiv.org/abs/1806.01260.
- He, Kaiming, et al. “Mask R-CNN.” arXiv.Org, 24 Jan. 2018, arxiv.org/abs/1703.06870.
- Lee, Seungyoo, et al. “Vehicle Distance Estimation from a Monocular Camera for Advanced Driver Assistance Systems.” MDPI, Multidisciplinary Digital Publishing Institute, 15 Dec. 2022, www.mdpi.com/2073-8994/14/12/2657.
- Lin, Tsung-Yi, et al. “Microsoft Coco: Common Objects in Context.” arXiv.Org, 21 Feb. 2015, arxiv.org/abs/1405.0312.
- Ranftl, René, et al. “Towards Robust Monocular Depth Estimation: Mixing Datasets for Zero-Shot Cross-Dataset Transfer.” arXiv.Org, 25 Aug. 2020, arxiv.org/abs/1907.01341.
- Reis, Dillon, et al. “Real-Time Flying Object Detection with Yolov8.” arXiv.Org, 17 May 2023, arxiv.org/abs/2305.09972.
- Song, Zhenbo, et al. “End-to-End Learning for Inter-Vehicle Distance and Relative Velocity Estimation in ADAS with a Monocular Camera.” arXiv.Org, 9 June 2020, arxiv.org/abs/2006.04082.
