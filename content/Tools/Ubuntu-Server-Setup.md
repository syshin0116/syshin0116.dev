---
title: Ubuntu 서버 초기 설정 스크립트
date: 2025-01-27
tags:
- Ubuntu
- server
- setup
- script
- docker
- devtools
- automation
- bash
- devops
- Infrastructure
- Tools
draft: false
enableToc: true
description: "새 Ubuntu 서버에 개발 도구, uv, Docker를 한 번에 설치하는 bash 스크립트와 실행 전 주의사항"
summary: "Ubuntu 서버를 새로 받을 때마다 같은 패키지를 설치하기가 번거로워 만든 스크립트이다. Git과 기본 개발 도구, uv, 공식 저장소의 Docker를 설치한다. 패키지별 용도와 함께 docker 그룹의 권한, 기존 컨테이너에 미치는 영향, 방화벽 관련 주의점을 정리한다."
published: 2025-01-27
modified: 2026-12-26
---
Ubuntu 서버를 새로 받을 때마다 같은 패키지를 설치하기가 귀찮아서 한 번에 설치하는 스크립트를 만들었다. 기본 개발 도구, uv, Docker를 설치하며, SSH나 방화벽 같은 보안 설정은 포함하지 않는다.

> [!warning] 실행하기 전에
> - Ubuntu 전용이다. Docker의 Ubuntu용 저장소를 등록하므로 Debian이나 다른 배포판에서는 그대로 쓸 수 없다.
> - 새 서버를 기준으로 만들었다. 시스템 패키지를 모두 업그레이드하고 기존 Docker 관련 패키지를 제거하므로, 컨테이너가 돌고 있는 서버에서 실행하면 서비스가 중단될 수 있다.
> - `sudo` 권한과 인터넷 연결이 필요하다.

## 설치 스크립트

```bash
#!/bin/bash

set -e

echo "🚀 Ubuntu 서버 초기 설정을 시작합니다..."

echo "📦 시스템 패키지 업데이트 중..."
sudo apt update && sudo apt upgrade -y

echo "🛠️ 기본 개발 도구 설치 중..."
sudo apt install -y \
    build-essential \
    git \
    curl \
    wget \
    unzip \
    vim \
    htop \
    net-tools \
    lsof \
    tmux

echo "🐍 UV (Python Package Manager) 설치 중..."
curl -LsSf https://astral.sh/uv/install.sh | sh
source $HOME/.local/bin/env

echo "🗑️ 기존 Docker 패키지 제거 중..."
for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do 
    sudo apt-get remove -y $pkg 2>/dev/null || true
done

echo "🐳 Docker 공식 버전 설치 중..."
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | \
sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

echo "👥 사용자를 docker 그룹에 추가 중..."
sudo usermod -aG docker $USER

echo "✅ 설치 완료!"
echo ""
echo "📋 설치된 버전 확인:"
echo "Git: $(git --version)"
echo "UV: $(uv --version 2>/dev/null || echo 'UV 설치 완료 (재로그인 필요)')"
echo "Docker: $(docker --version)"
echo ""
echo "⚠️ Docker를 sudo 없이 사용하려면 로그아웃 후 다시 로그인하세요."
echo "🎉 Ubuntu 서버 초기 설정이 완료되었습니다!"
```

마지막에 추가한 `docker` 그룹은 다시 로그인해야 적용된다.

2026년 12월 기준 [Docker 설치 문서](https://docs.docker.com/engine/install/ubuntu/)는 저장소를 `docker.list` 대신 `docker.sources` 형식으로 등록하고, 제거할 패키지 목록에 `docker-buildx`도 포함한다.

## 설치되는 패키지

| 분류 | 패키지/도구 | 설명 | 용도 |
|---------|------------|------|------|
| 시스템 기본 | `build-essential` | GCC 컴파일러, make 등 기본 빌드 도구 | C/C++ 컴파일, 패키지 빌드 |
| 버전 관리 | `git` | 분산 버전 관리 시스템 | 소스 코드 관리, 협업 |
| 네트워크 | `curl` | 명령줄 데이터 전송 도구 | API 호출, 파일 다운로드 |
| 네트워크 | `wget` | 파일 다운로드 도구 | 웹에서 파일 다운로드 |
| 네트워크 | `net-tools` | 네트워크 유틸리티(`ifconfig`, `netstat` 등) | 네트워크 설정 확인 |
| 압축 | `unzip` | ZIP 파일 압축 해제 도구 | 압축 파일 처리 |
| 편집기 | `vim` | 텍스트 편집기 | 파일 편집, 설정 수정 |
| 모니터링 | `htop` | 대화형 프로세스 뷰어 | 시스템 리소스 모니터링 |
| 프로세스 | `lsof` | 열린 파일 목록 도구 | 포트 사용 확인, 프로세스 추적 |
| 터미널 | `tmux` | 터미널 멀티플렉서 | 세션 관리, 백그라운드 실행 |
| Python | `uv` | Python 패키지 관리자 | Python 패키지 설치/관리 |
| 컨테이너 | `docker-ce` | Docker 커뮤니티 에디션 | 컨테이너 실행 |
| 컨테이너 | `docker-ce-cli` | Docker 명령줄 인터페이스 | Docker 명령어 사용 |
| 컨테이너 | `containerd.io` | 컨테이너 런타임 | 컨테이너 실행 환경 |
| 컨테이너 | `docker-buildx-plugin` | Docker 빌드 확장 | 멀티 플랫폼 이미지 빌드 |
| 컨테이너 | `docker-compose-plugin` | Docker Compose V2 | 멀티 컨테이너 앱 관리 |

## 보안 주의사항

- `docker` 그룹의 사용자는 [root와 같은 수준의 권한](https://docs.docker.com/engine/install/linux-postinstall/)을 얻는다. 관리자만 추가하고, 여러 사람이 쓰는 서버라면 `sudo docker`를 쓰거나 rootless 모드를 검토한다.
- Docker가 공개한 포트는 [ufw 규칙을 거치지 않는다](https://docs.docker.com/engine/network/packet-filtering-firewalls/). ufw에서 막아 둔 포트도 `-p 8080:80`으로 실행하면 외부에 열린다. 서버 안에서만 쓸 포트는 `-p 127.0.0.1:8080:80`으로 묶고, 클라우드 보안 그룹에서도 제한한다.
- uv 설치는 내려받은 스크립트를 바로 실행한다. 내용을 확인하려면 파일로 저장해 읽은 뒤 실행한다.

## 설치 확인

```bash
# 시스템 정보
lsb_release -a

# 설치된 도구 버전 확인
git --version
uv --version
docker --version
docker compose version

# Docker 그룹 확인
groups $USER
```
