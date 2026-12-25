---
title: "Docker 컨테이너 기초"
tags:
  - docker
  - container
  - devops
  - virtualization
  - Backend
  - docker-compose
  - Infrastructure
summary: "Docker는 OS 커널을 공유하는 앱 수준 가상화 기술이다. VM(수 GB, 하이퍼바이저)과 달리 컨테이너는 수십 MB로 가볍고 빠르다. Docker Compose로 멀티 컨테이너를 실행하며, 컨테이너 간 통신 시 localhost 대신 서비스 이름을 호스트로 사용한다."
sources:
  - content/Tools/Docker/2023-05-08-Docker와 VM 차이.md
  - content/Tools/Docker/2023-11-09-Docker-실습.md
  - content/Tools/Docker/2024-03-27-Docker Compose에서 Flask와 MySQL 연결 문제.md
status: budding
confidence: high
reviewed: null
created: 2026-04-26
updated: 2026-12-26
draft: false
---

## Key Claims

- Docker는 컨테이너(코드 + 의존성 + 실행 환경 패키지)를 이용한 앱 수준 가상화 기술이다. 여러 컨테이너가 호스트 OS 커널을 공유하며 격리된 프로세스로 실행된다.[^1]
- VM vs Docker: VM은 하이퍼바이저로 전체 OS를 가상화(수 GB, 느림), Docker는 커널 공유로 앱만 격리(수십 MB, 빠름).[^1]
- Docker 이미지는 레지스트리(Docker Hub)에서 pull하거나 Dockerfile로 직접 빌드한다.[^1]
- 핵심 run 옵션: `-it`(대화형 터미널), `--ipc=host`(호스트와 IPC 자원 공유. 격리가 약해지므로 신뢰하는 이미지에만 사용), `--gpus all`(NVIDIA GPU 사용), `-v` 볼륨과 바인드 마운트. 옵션은 이미지 이름 앞에 둔다.[^2]
- Docker Compose: 여러 컨테이너를 YAML 파일 하나로 정의하고 실행하는 도구. 코드나 Compose 파일을 바꿨으면 재시작 대신 `docker compose up -d --build`로 다시 만든다.[^3]
- **컨테이너 간 통신**: Docker Compose 환경에서 Flask가 MySQL에 접속할 때 호스트를 `localhost`가 아닌 **서비스 이름**(또는 컨테이너 이름)으로 지정하고, 포트는 컨테이너 포트인 3306을 쓴다. 두 컨테이너는 같은 네트워크에 있어야 한다.[^3]
- `docker network ls`로 네트워크를 찾고 `docker network inspect <network_name>`으로 연결된 컨테이너를 확인한다.[^3]

## Examples / Code

기본 Docker 명령어:

```bash
# 이미지 pull 및 실행
docker pull ultralytics/ultralytics:latest
docker run -it --ipc=host docker.io/ultralytics/ultralytics:latest

# 컨테이너 관리
docker ps          # 실행 중인 컨테이너
docker ps -a       # 전체 컨테이너
docker stop <id>
docker rm <id>

# 컨테이너 내부 접속
docker exec -it <container_name> bash
```

Docker Compose Flask + MySQL 연결 패턴:

```yaml
# docker-compose.yml
services:
  db:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD}
      MYSQL_DATABASE: proposalDB
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h localhost"]
      interval: 5s
      retries: 10

  api:
    build: .
    environment:
      # 호스트를 'localhost'가 아닌 서비스 이름 'db'로 지정
      DB_HOST: db
      DB_PORT: "3306"
    depends_on:
      db:
        condition: service_healthy
```

## Footnotes

[^1]: content/Tools/Docker/2023-05-08-Docker와 VM 차이.md
[^2]: content/Tools/Docker/2023-11-09-Docker-실습.md
[^3]: content/Tools/Docker/2024-03-27-Docker Compose에서 Flask와 MySQL 연결 문제.md
