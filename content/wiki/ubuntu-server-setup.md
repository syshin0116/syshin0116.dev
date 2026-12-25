---
title: "Ubuntu 서버 초기 설정"
tags:
  - Ubuntu
  - server
  - devops
  - docker
  - bash
  - Infrastructure
  - setup
  - python
summary: "Ubuntu 서버를 새로 받을 때 필수 패키지를 한 번에 설치하는 bash 스크립트다. build-essential, git, curl, tmux 등 기본 도구와 함께 Python용 uv, Docker CE(공식 레포지토리 경유)를 설치하고 사용자를 docker 그룹에 추가한다."
sources:
  - content/Tools/Ubuntu-Server-Setup.md
status: seedling
confidence: medium
reviewed: null
created: 2026-04-26
updated: 2026-12-26
draft: false
---

## Key Claims

- 스크립트는 Ubuntu 전용이며(Debian에서는 그대로 쓸 수 없음) `sudo` 권한이 필요하다. 시스템 패키지를 업그레이드하고 기존 Docker 패키지를 제거하므로 새 서버에서 실행한다.[^1]
- 기본 도구 설치: `build-essential`, `git`, `curl`, `wget`, `unzip`, `vim`, `htop`, `net-tools`, `lsof`, `tmux`.[^1]
- Python 패키지 관리자로 `uv`를 설치한다.[^1]
- [[docker|Docker]]는 기존 `docker.io` 등을 제거하고 **Docker 공식 apt 저장소**에서 설치한다.[^1]
- Docker 설치 후 `sudo usermod -aG docker $USER`로 사용자를 docker 그룹에 추가한다. 재로그인해야 적용되며, 이 그룹의 사용자는 root와 같은 수준의 권한을 얻는다.[^1]
- Docker가 공개한 포트는 ufw 규칙을 거치지 않는다. 서버 안에서만 쓸 포트는 `127.0.0.1`로 묶는다.[^1]

## Examples / Code

전체 설치 스크립트:

```bash
#!/bin/bash
set -e

sudo apt update && sudo apt upgrade -y

sudo apt install -y \
    build-essential git curl wget unzip vim htop net-tools lsof tmux

# UV (Python 패키지 관리자)
curl -LsSf https://astral.sh/uv/install.sh | sh
source $HOME/.local/bin/env

# 기존 Docker 패키지 제거
for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do
    sudo apt-get remove -y $pkg 2>/dev/null || true
done

# Docker 공식 버전 설치
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | \
sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

sudo usermod -aG docker $USER
```

주요 패키지 용도:

| 패키지 | 설명 |
|--------|------|
| `tmux` | 터미널 세션 유지 (SSH 끊겨도 프로세스 유지) |
| `lsof` | 포트 사용 확인 (`lsof -i :8080`) |
| `htop` | CPU/메모리 실시간 모니터링 |
| `uv` | Python 패키지 설치와 관리 |
| `docker-compose-plugin` | Docker Compose V2 (`docker compose` 명령) |

## Footnotes

[^1]: content/Tools/Ubuntu-Server-Setup.md
