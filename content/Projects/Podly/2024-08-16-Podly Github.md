---
title: Podly Git 서브모듈 활용 가이드
date: 2024-08-16
tags:
- podly
- git
- submodule
- version-control
- project-structure
- GitHub
draft: false
enableToc: true
description: Podly 백엔드와 프론트엔드 레포를 Git 서브모듈로 묶은 구조와 클론, 업데이트 명령
summary: "Podly는 백엔드와 프론트엔드를 별도 레포로 관리하고 메인 레포에서 Git 서브모듈로 묶었다. 디렉토리 구조, 최초 클론, 서브모듈 업데이트 명령을 정리하고, 메인 레포가 기록한 커밋으로 맞추는 명령과 원격 최신 커밋을 받는 명령의 차이를 설명한다."
published: 2024-08-16
modified: 2026-12-26
---
Podly는 백엔드와 프론트엔드를 각각 독립된 Git 레포지토리로 두고, 메인 레포지토리에서 서브모듈로 묶어 관리한다. 두 컴포넌트를 따로 개발하고 버전 관리하면서 메인 레포에는 함께 동작하는 커밋 조합을 기록하려는 구성이다.

## 레포지토리 구조

메인 레포를 서브모듈까지 클론하면 로컬 구조는 다음과 같다.

```
podly/
├── .git/            # Git 관련 디렉토리
├── .gitmodules      # 서브모듈의 경로와 원격 레포지토리 URL
├── backend/         # 백엔드 서브모듈
├── frontend/        # 프론트엔드 서브모듈
└── README.md        # 메인 프로젝트 설명 파일
```

메인 레포는 서브모듈의 파일을 직접 담지 않고 어느 커밋을 쓰는지만 기록한다. 그래서 서브모듈에 새 커밋이 생겨도 메인 레포에서 그 변경을 커밋하기 전까지는 이전 커밋을 가리킨다.

## 최초 클론

```bash
git clone --recurse-submodules https://github.com/GovTech-GenAI/podly.git
```

메인 레포를 클론하면서 서브모듈까지 초기화하고 내려받는다. 2026년 12월 기준 이 주소는 공개 접근이 되지 않아(404) 권한이 있는 계정으로만 클론할 수 있거나 레포가 옮겨진 상태로 보인다.

## 업데이트

메인 레포를 먼저 받고 서브모듈을 원격의 최신 커밋으로 옮긴다.

```bash
git pull origin main
git submodule update --remote
```

`--remote`로 받은 커밋이 메인 레포의 기록과 다르면 `git status`에 서브모듈이 변경된 파일로 나온다. 이 상태를 팀과 공유하려면 메인 레포에서 커밋한다.

```bash
git add backend frontend
git commit -m "서브모듈 업데이트"
```

다른 팀원이 기록한 조합을 그대로 재현할 때는 `--remote`를 빼고 실행한다.

```bash
git submodule update --init --recursive
```

| 명령 | 체크아웃하는 커밋 |
| --- | --- |
| `git submodule update --init --recursive` | 메인 레포에 기록된 커밋 |
| `git submodule update --remote` | 서브모듈 원격 브랜치의 최신 커밋 |

두 명령 모두 기본 설정에서는 서브모듈을 detached HEAD 상태로 둔다. 서브모듈 안에서 코드를 고치려면 `git switch main`처럼 브랜치로 옮긴 다음 작업한다. 옵션별 동작은 [git-submodule 문서](https://git-scm.com/docs/git-submodule)에 있다.

메인 레포의 README에도 클론과 업데이트 명령을 같은 순서로 적어 두었다.

## 관련 글

- [[Projects/Podly/2024-08-17-Podly 백엔드 Todo|Podly 백엔드 개발 계획]]
- [[Projects/Podly/2024-09-01-Podly_배포|Podly 배포 전략 및 인프라 설계]]
