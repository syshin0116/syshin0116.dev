---
title: GitHub Actions와 GCP를 활용한 CI/CD 구축 가이드
date: 2024-11-17
tags:
- github-actions
- cicd
- gcp
- docker
- Deployment
- devops
draft: false
enableToc: true
description: "main 브랜치에 push하면 GitHub Actions가 Docker 이미지를 빌드해 Docker Hub에 올리고 GCP Compute Engine에 배포하는 과정을 단계별로 정리한다."
summary: "GitHub Actions로 GCP Compute Engine에 자동 배포하는 실습 글이다. Docker Hub 저장소와 GCP VM을 준비하고, SSH 키와 토큰을 GitHub Secrets에 등록하고, 이미지를 빌드해 올린 뒤 서버에서 내려받아 실행하는 워크플로를 만든다. SSH 키 대신 Workload Identity Federation을 쓰는 방법도 짧게 소개한다."
published: 2024-11-17
modified: 2026-12-25
---
main 브랜치에 push하면 GitHub Actions가 Docker 이미지를 빌드해 Docker Hub에 올리고, GCP 서버가 새 이미지를 받아 실행하는 파이프라인을 만들었다. 서버에서 직접 빌드하지 않고 레지스트리를 거치는 이유와 GitHub Actions의 기본 개념은 [[2024-11-09-정리-Github CI CD - GCP|GitHub CI/CD와 GCP 통합 정리]]에 있다.

## 전체 흐름

```mermaid
sequenceDiagram
    participant D as 개발자
    participant G as GitHub Actions
    participant H as Docker Hub
    participant S as GCP VM
    D->>G: main에 push
    G->>G: 이미지 빌드
    G->>H: 이미지 push
    G->>S: SSH 접속
    S->>H: docker compose pull
    H-->>S: 새 이미지
    S->>S: docker compose up -d
```

서버에는 소스 코드를 두지 않는다. `.env`, `compose.yaml`, `nginx.conf`만 미리 만들어 둔다.

필요한 것은 GCP 계정, Docker Hub 계정, GitHub 저장소다. 예시는 FastAPI와 Nginx로 구성한 프로젝트를 기준으로 한다.

## 1. 서버와 이미지 저장소 준비

### GCP Compute Engine 인스턴스

- VM 인스턴스를 생성하고 Docker와 Docker Compose를 설치한다.
- 방화벽에서 웹 포트(80, 443)를 연다.
- SSH 키를 설정해 원격 접속을 준비한다.

FastAPI(8000)나 MySQL(3306) 포트는 외부에 열 필요가 없다. 같은 Compose 네트워크의 컨테이너끼리는 호스트에 포트를 공개하지 않아도 [컨테이너 포트로 통신](https://docs.docker.com/compose/how-tos/networking/)한다.

### Docker Hub 레포지토리

1. 로그인 후 Repositories 탭을 클릭한다.

![Docker Hub의 Repositories 탭 화면](https://i.imgur.com/yRYqs6j.png)

2. Create Repository를 클릭하고 이름과 공개 범위를 정한다. Public은 누구나 이미지를 볼 수 있고, Private은 권한이 있는 사용자만 접근할 수 있다. 소스 코드가 이미지에 들어가므로 Private을 권한다.

![Docker Hub 레포지토리 생성 화면. 이름과 설명을 입력하고 Public과 Private 중 하나를 고른다](https://i.imgur.com/0IoEjzc.png)

3. Create 버튼을 클릭한다.

나는 레포지토리 하나(`modular-rag`)에 `fastapi-latest`, `nginx-latest` 태그로 두 이미지를 구분했다.

## 2. 로컬에서 이미지 빌드

### Dockerfile

`docker/Dockerfile.fastapi`:
```Dockerfile
# FastAPI Dockerfile
FROM python:3.11-slim

WORKDIR /code

# Poetry 설치
RUN pip install poetry

# pyproject.toml 및 poetry.lock 복사
COPY ./fastapi/pyproject.toml ./fastapi/poetry.lock /code/

# 의존성 설치
RUN poetry install --no-root

# FastAPI 소스 코드 복사
COPY ./fastapi/ /code

# FastAPI 서버 실행
CMD ["poetry", "run", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
```

`docker/Dockerfile.nginx`:
```Dockerfile
# Nginx 기반 이미지
FROM nginx:alpine

# Nginx 설정 복사
COPY ./docker/nginx.conf /etc/nginx/nginx.conf
```

`--reload`는 코드가 바뀌면 서버를 다시 시작하는 개발용 옵션이다. 서버에 배포할 이미지에서는 빼는 것이 좋다.

### Compose 파일과 테스트

```yaml
version: '3.8'

services:
  fastapi:
    build:
      context: .
      dockerfile: ./docker/Dockerfile.fastapi
    container_name: fastapi
    ports:
      - "8000:8000"
    volumes:
      - ./fastapi:/app

  nginx:
    build:
      context: .
      dockerfile: ./docker/Dockerfile.nginx
    container_name: nginx
    ports:
      - "80:80"
    depends_on:
      - fastapi

```

이 파일은 로컬 테스트용이다. 그대로 쓸 때 확인할 부분이 있다.

- Dockerfile의 작업 디렉터리는 `/code`인데 볼륨은 `/app`에 연결되어 있다. 로컬 수정이 컨테이너에 바로 반영되게 하려면 `./fastapi:/code`로 맞춘다.
- `version` 항목은 [더 이상 쓰이지 않으며](https://docs.docker.com/reference/compose-file/version-and-name/) 경고만 출력하므로 지워도 된다.

빌드하고 실행한 뒤 `http://localhost`에서 Nginx를 거쳐 FastAPI에 연결되는지 확인한다. FastAPI에 직접 접속하는 주소는 `http://localhost:8000`이다.

```bash
docker compose build
docker compose up
```

### Docker Hub에 push

로컬 이미지에 Docker Hub 레포지토리 이름으로 태그를 붙인다.

```bash
docker tag <이미지-ID> <dockerhub-username>/<repository-name>:<tag>
```

예:
```bash
docker tag modular-rag-fastapi:latest syshin0116/modular-rag:fastapi-latest
docker tag modular-rag-nginx:latest syshin0116/modular-rag:nginx-latest
```

```bash
docker push syshin0116/modular-rag:fastapi-latest
docker push syshin0116/modular-rag:nginx-latest
```

![fastapi-latest와 nginx-latest 이미지를 Docker Hub에 push한 터미널 화면](https://i.imgur.com/HFlbG0d.png)

GitHub Actions에서는 `docker tag`를 실행하지 않는다. Compose 파일의 각 서비스에 `image`를 지정해 두면 `docker compose build`가 그 이름으로 이미지를 만들고, 서버의 `docker compose pull`도 같은 이미지를 받는다.

```yaml
services:
  fastapi:
    image: syshin0116/modular-rag:fastapi-latest
  nginx:
    image: syshin0116/modular-rag:nginx-latest
```

## 3. GitHub Secrets 등록

GitHub 저장소의 Settings → Secrets and variables → Actions에서 New repository secret을 클릭해 다음 값을 추가한다.

| 이름 | 값 |
|---|---|
| `DOCKER_USERNAME` | Docker Hub 사용자명 |
| `DOCKER_PASSWORD` | Docker Hub 액세스 토큰 |
| `GCP_IP` | Compute Engine 외부 IP 주소 |
| `GCP_USERNAME` | VM의 사용자 이름 |
| `GCP_SSH_KEY` | VM 접속용 SSH 프라이빗 키 |

![GitHub 저장소의 Actions secrets 화면. 다섯 개의 시크릿이 등록되어 있다](https://i.imgur.com/UPdNQqy.png)

### `DOCKER_PASSWORD`

계정 비밀번호를 넣어도 동작하지만 액세스 토큰을 권한다. 토큰은 비밀번호를 바꾸지 않고 폐기할 수 있고, 2단계 인증을 켠 계정은 [CLI에서 비밀번호로 로그인할 수 없다](https://docs.docker.com/security/access-tokens/). Docker Home의 Account settings → [Personal access tokens](https://docs.docker.com/security/access-tokens/personal-access-tokens/)에서 읽기와 쓰기 권한으로 만든다.

### `GCP_IP`와 `GCP_USERNAME`

외부 IP는 GCP Console의 Compute Engine → VM 인스턴스 목록에서 확인한다. 기본 임시 IP는 VM을 껐다 켜면 바뀔 수 있으므로 고정 IP로 승격해 두는 편이 낫다.

사용자 이름은 VM에 SSH로 접속해 확인한다. SSH 키를 등록할 때 원하는 이름을 정할 수도 있다.

```bash
whoami
```

### `GCP_SSH_KEY`

1. 배포 전용 SSH 키를 만든다. 개인 키(`~/.ssh/id_rsa`)를 함께 쓰면 유출됐을 때 폐기 범위가 커진다. `-C`에는 VM의 사용자 이름을 넣는다. GCP는 [공개 키 뒤에 적힌 이름](https://docs.cloud.google.com/compute/docs/connect/add-ssh-keys)을 VM 사용자로 사용한다.

```bash
ssh-keygen -t rsa -b 4096 -f ~/.ssh/gcp_deploy -C "VM_사용자이름"
```

2. 공개 키(`~/.ssh/gcp_deploy.pub`)를 GCP에 등록한다. VM 인스턴스 이름을 클릭하고 수정(Edit) → SSH 키 → 항목 추가에 붙여넣은 뒤 저장한다.
3. 프라이빗 키(`~/.ssh/gcp_deploy`)의 전체 내용을 GitHub Secrets에 `GCP_SSH_KEY`로 등록한다.

키 생성과 등록 화면은 [[2024-09-23-GCP VSCODE SSH 연결 방법|GCP VM과 VS Code SSH 연결 설정]]에서도 다룬다.

## 4. 워크플로 작성

`.github/workflows/deploy.yml` 파일을 만든다.

```yaml
name: CI/CD to Docker Hub, GCP Server

on:
  push:
    branches:
      - main  # main 브랜치에 Push 시 실행

jobs:
  deploy:
    runs-on: ubuntu-latest

    steps:
    # 1. 코드 체크아웃
    - name: Checkout code
      uses: actions/checkout@v4

    # 2. Docker Hub 로그인
    - name: Log in to Docker Hub
      run: echo "${{ secrets.DOCKER_PASSWORD }}" | docker login -u "${{ secrets.DOCKER_USERNAME }}" --password-stdin

    # 3. Docker, Docker Compose 설치
    - name: Install Docker and Docker Compose
      run: |
        # Add Docker's official GPG key:
        sudo apt-get update
        sudo apt-get install ca-certificates curl
        sudo install -m 0755 -d /etc/apt/keyrings
        sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
        sudo chmod a+r /etc/apt/keyrings/docker.asc

        # Add the repository to Apt sources:
        echo \
          "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
          $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
          sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
        sudo apt-get update
        sudo apt-get install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    # 4. Docker Compose로 이미지 빌드
    - name: Build Docker images
      run: |
        docker compose build

    # 5. Docker 이미지 푸시
    - name: Push Docker images to Docker Hub
      run: |
        docker push syshin0116/modular-rag:fastapi-latest
        docker push syshin0116/modular-rag:nginx-latest

    # 6. GCP 서버로 배포
    - name: Deploy to GCP Server
      uses: appleboy/ssh-action@master
      with:
        host: ${{ secrets.GCP_IP }}
        username: ${{ secrets.GCP_USERNAME }}
        key: ${{ secrets.GCP_SSH_KEY }}
        script: |
          cd /home/syshin0116/modular-rag
          docker compose pull
          docker compose up -d --remove-orphans
```

당시에는 버전 문제가 있어 `appleboy/ssh-action@master`로 설정했다. 2026년 12월 기준으로 다시 만든다면 다음을 바꾸는 것이 좋다.

- 3단계는 지운다. GitHub이 제공하는 [Ubuntu 러너](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md)에는 Docker와 Docker Compose가 이미 설치되어 있다.
- `appleboy/ssh-action@v1`처럼 버전을 고정한다. `@master`는 액션 저장소가 바뀔 때마다 내 배포도 예고 없이 바뀐다. 시크릿을 넘기는 액션이므로 커밋 해시로 고정하면 더 안전하다.
- 배포 스크립트 첫 줄에 `set -e`를 넣는다. `docker compose pull`이 실패했을 때 이전 이미지로 `up`이 실행되고 성공으로 표시되는 일을 막는다.

## 5. 서버에 설정 파일 생성

첫 배포 전에 서버의 배포 폴더에 `.env`, `compose.yaml`, `nginx.conf`를 만든다. 파일이 없으면 `docker compose pull`이 "no configuration file provided: not found" 오류로 실패한다.

![GCP VM의 modular-rag 폴더에 .env와 compose.yaml을 만든 터미널 화면. 만들기 전에는 docker compose pull이 실패했다](assets/gcp-vm-compose-setup.png)

## 6. 배포 확인

main 브랜치에 push한다.

![deploy.yml을 추가한 커밋을 main 브랜치에 push한 터미널 화면](https://i.imgur.com/r8zIJUn.png)

GitHub Actions에서 단계별 진행 상황을 확인한다. 마지막 단계의 로그에 컨테이너가 Started로 표시되면 배포가 끝난 것이다.

![워크플로가 Docker 설치 단계를 실행하는 화면](https://i.imgur.com/hlsPPl5.png)

![Deploy to GCP Server 단계의 로그. 이미지를 받은 뒤 fastapi와 nginx 컨테이너가 시작됐다](https://i.imgur.com/53YgSIb.png)

와...수많은 시도 후에 성공했다...

비하인드 신.. 마지막에 막혔던 부분은 서버에 `nginx.conf`가 없던 것이었다.

![실패한 워크플로 실행이 이어진 목록. 맨 위에 nginx.conf를 서버에 추가한 뒤의 실행이 대기 중이다](https://i.imgur.com/T4yy3zL.png)
![nginx.conf를 추가한 실행이 성공으로 바뀐 목록](https://i.imgur.com/eXiVfRD.png)

## SSH 키를 없애려면: Workload Identity Federation

이 구성은 만료되지 않는 SSH 프라이빗 키를 GitHub에 보관하고, SSH 포트도 GitHub 러너가 접속할 수 있게 열어 두어야 한다. 개인 서버에서는 단순해서 쓸 만하지만, 운영 서버라면 장기 키를 없애는 편이 안전하다.

Google은 배포 파이프라인에서 서비스 계정 키(JSON) 대신 [Workload Identity Federation](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)을 권장한다. GitHub이 실행마다 발급하는 OIDC 토큰을 GCP의 단기 자격 증명으로 바꾸므로 저장할 키가 없다. 워크플로에는 권한과 [인증 액션](https://github.com/google-github-actions/auth)을 추가한다.

```yaml
permissions:
  contents: read
  id-token: write

steps:
  - uses: actions/checkout@v7
  - uses: google-github-actions/auth@v3
    with:
      project_id: PROJECT_ID
      workload_identity_provider: projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID
```

GCP에서 공급자를 만들 때는 내 조직이나 저장소의 토큰만 받도록 속성 조건을 반드시 지정한다. GitHub은 모든 조직에 같은 발급자 URL을 쓰기 때문이다. 인증 주체에 필요한 IAM 역할을 부여하면 Docker Hub 대신 Artifact Registry에 이미지를 올리거나, [`gcloud compute ssh --tunnel-through-iap`](https://docs.cloud.google.com/compute/docs/connect/ssh-using-iap)으로 외부 IP 없이 VM에 접속할 수 있다.
