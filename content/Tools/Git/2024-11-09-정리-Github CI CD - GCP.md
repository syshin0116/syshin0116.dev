---
title: GitHub CI/CD와 GCP 통합 정리
date: 2024-11-09
tags:
- github-actions
- cicd
- gcp
- devops
- automation
- cloud
draft: false
enableToc: true
description: "GitHub Actions의 구성 요소와 배포 방식 두 가지를 비교해, GCP 개인 서버에 쓸 CI/CD 구조를 정한 개념 정리."
summary: "GCP 개인 서버에 자동 배포를 붙이기 전에 정리한 개념 글이다. CI와 CD의 차이, GitHub Actions의 워크플로 구성 요소, 서버에서 직접 docker build하는 방식과 레지스트리로 이미지를 push/pull하는 방식을 비교하고 후자를 골랐다. 실제 구축 과정은 이어지는 실습 글에서 다룬다."
published: 2024-11-09
modified: 2026-12-25
---
GCP에 만든 개인 서버에 배포할 때마다 드는 시간을 줄이려고 CI/CD를 공부했다. 비교 끝에 GitHub Actions에서 Docker 이미지를 빌드해 레지스트리에 올리고, 서버는 이미지를 받아 실행하는 방식을 골랐다. 이 글은 필요한 개념과 고른 이유를 정리하고, 실제 구축 과정은 [[2024-11-17-방법-Github CI CD - GCP|GCP CI/CD 구축 실습]]에서 다룬다.

## CI와 CD

- CI(Continuous Integration, 지속적 통합): 여러 개발자의 코드 변경을 중앙 리포지토리에 자주 병합하고 자동으로 빌드하고 테스트한다. 충돌과 문제를 일찍 발견할 수 있다.
- CD(Continuous Deployment, 지속적 배포): CI를 통과한 코드를 프로덕션 환경에 자동으로 배포한다. 수동 배포에서 생기는 실수를 줄인다.

GCP에도 Cloud Build, Cloud Deploy 같은 CI/CD 서비스가 있다. 나는 GitHub Actions를 공부하는 것이 목적이라 쓰지 않았다. 다른 도구와의 비교는 [[2025-05-08-CICD 툴 비교|CI/CD 툴 비교]]에 정리했다.

## GitHub Actions의 구성 요소

[GitHub Actions](https://docs.github.com/ko/actions)는 리포지토리에서 빌드, 테스트, 배포를 자동화하는 플랫폼이다. 이벤트가 워크플로를 실행하고, 워크플로 안의 잡이 스텝을 순서대로 처리한다.

```mermaid
flowchart TB
    E[이벤트<br/>push, pull request] -->|실행| W[워크플로<br/>YAML 파일]
    W --> J1[잡: 빌드와 테스트]
    J1 -->|needs로 순서 지정| J2[잡: 배포]
    J1 --> S1[스텝: 액션 실행]
    S1 --> S2[스텝: 셸 명령]
```

- 워크플로(Workflow): 자동화 과정을 정의하는 YAML 파일. `.github/workflows` 디렉터리에 둔다.
- 이벤트(Event): 코드 푸시, 풀 리퀘스트 생성처럼 워크플로를 실행하는 활동
- 잡(Job): 스텝의 묶음. 잡마다 독립된 가상 환경에서 실행되고, 순서를 지정하지 않으면 병렬로 실행된다.
- 스텝(Step): 잡 안에서 순서대로 실행되는 셸 스크립트나 액션
- 액션(Action): 자주 쓰는 작업을 재사용할 수 있게 만든 코드. GitHub Marketplace에서 찾을 수 있다.

실행 환경은 Linux, macOS, Windows 중에서 고른다. 다음은 `main`에 푸시할 때마다 테스트를 실행하는 워크플로다.

```yaml
name: CI Pipeline
on:
  push:
    branches:
      - main
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '14'
      - name: Install dependencies
        run: npm install
      - name: Run tests
        run: npm test

```

Node.js 14는 [지원이 끝난 버전](https://nodejs.org/en/about/previous-releases)이다. 새로 작성할 때는 LTS 버전을 지정하고, 2026년 12월 기준 최신 메이저인 [`actions/checkout@v7`](https://github.com/actions/checkout/releases)과 [`actions/setup-node@v7`](https://github.com/actions/setup-node/releases)을 쓴다. `npm install`보다는 lockfile대로 설치하는 `npm ci`가 CI에 맞다.

## 배포 방식 비교

### 서버에서 직접 빌드

소스 코드와 도커 관련 파일(Dockerfile, docker-compose.yaml, .env 등)을 서버로 복사하고, 서버에서 `docker build`를 실행한다. 구성이 단순하지만 서버마다 복사와 빌드를 반복해야 하고, 빌드 환경에 따라 결과가 달라질 수 있다.

### 레지스트리로 이미지 전달

로컬이나 CI/CD 서버에서 이미지를 빌드해 컨테이너 레지스트리(Docker Hub, GCP Artifact Registry 등)에 올린다. 서버는 `docker pull`로 이미지를 받아 실행한다. 레지스트리 설정이 필요하지만 모든 서버가 같은 이미지를 쓴다.

| 항목 | 서버에서 `docker build` | Docker push/pull |
|---|---|---|
| 소스 코드 | 서버로 복사 | 서버에 복사하지 않음 |
| 빌드 위치 | 서버 | 로컬 또는 CI/CD 서버 |
| 여러 서버 배포 | 서버마다 빌드 | 같은 이미지를 `pull` |
| 일관성 | 서버 환경에 따라 결과가 달라질 수 있음 | 동일한 이미지를 사용 |
| 민감 정보 | 코드와 `.env`가 서버에 노출될 가능성 | `.env`는 서버에서만 관리 |
| 초기 설정 | 단순함 | 레지스트리 연결 필요 |
| 네트워크 사용 | 코드 업로드 (소량) | 이미지 푸시/풀 (대량) |

서버가 한 대이고 배포가 드물면 직접 빌드로도 충분하다. 서버 사양이 낮아 빌드가 부담스럽거나, 이전 이미지로 되돌릴 일이 있거나, 서버가 여러 대라면 레지스트리 방식이 낫다. 되돌리려면 이미지마다 커밋 해시 같은 고유한 태그를 붙여야 한다.

나는 직접 빌드 방식을 수동으로 주로 사용하고 있었고, 이번에 레지스트리 방식을 GitHub Actions로 자동화하기로 했다.

## 샘플 워크플로 실행

[GitHub 문서](https://docs.github.com/en/actions/about-github-actions/understanding-github-actions)의 데모 워크플로로 동작을 확인했다. `.github/workflows/` 폴더를 만들고 `github-actions-demo.yml`로 저장한다.

```bash
mkdir -p .github/workflows/
```

```yaml
name: GitHub Actions Demo
run-name: ${{ github.actor }} is testing out GitHub Actions 🚀
on: [push]
jobs:
  Explore-GitHub-Actions:
    runs-on: ubuntu-latest
    steps:
      - run: echo "🎉 The job was automatically triggered by a ${{ github.event_name }} event."
      - run: echo "🐧 This job is now running on a ${{ runner.os }} server hosted by GitHub!"
      - run: echo "🔎 The name of your branch is ${{ github.ref }} and your repository is ${{ github.repository }}."
      - name: Check out repository code
        uses: actions/checkout@v4
      - run: echo "💡 The ${{ github.repository }} repository has been cloned to the runner."
      - run: echo "🖥️ The workflow is now ready to test your code on the runner."
      - name: List files in the repository
        run: |
          ls ${{ github.workspace }}
      - run: echo "🍏 This job's status is ${{ job.status }}."

```

![터미널에서 .github/workflows 폴더를 만들고 github-actions-demo.yml 내용을 확인한 화면](https://i.imgur.com/Hek3ndh.png)

push하면 저장소의 Actions 탭에 실행 기록이 생긴다. 실행을 누르면 잡 목록이, 잡을 누르면 스텝별 로그가 나온다.

![Actions 탭의 워크플로 실행 목록. GitHub Actions Demo가 18초 만에 성공했다](https://i.imgur.com/0ijXeL7.png)
![실행 상세 화면. Explore-GitHub-Actions 잡이 성공으로 표시된다](https://i.imgur.com/tij8pdJ.png)
![잡 로그 화면. 각 스텝의 실행 결과가 순서대로 나온다](https://i.imgur.com/95M2ztm.png)

다음 단계인 이미지 빌드와 GCP 서버 배포는 [[2024-11-17-방법-Github CI CD - GCP|GCP CI/CD 구축 실습]]에서 이어진다.
