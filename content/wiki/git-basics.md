---
title: "Git / GitHub 기초"
tags:
  - git
  - GitHub
  - version-control
  - devops
  - CLI
  - Backend
summary: "Git은 Linus Torvalds가 2005년 개발한 분산형 버전 관리 시스템(DVCS)이다. GitHub는 Git 저장소를 클라우드에서 호스팅하는 서비스다. 핵심 명령어(add, commit, push, branch, merge, rebase)와 브랜치 전략을 정리한다."
sources:
  - content/Tools/Git/2022-09-08-_Github_Github정리.md
status: seedling
confidence: medium
reviewed: null
created: 2026-04-26
updated: 2026-12-26
draft: false
---

## Key Claims

- Git: 2005년 Linus Torvalds가 개발한 분산형 버전 관리 시스템(DVCS). 파일 변경사항을 로컬에서 추적한다.[^1]
- GitHub: Git 프로젝트를 클라우드에서 호스팅하는 서비스. Git(로컬) + GitHub(원격 공유)의 조합이 표준 워크플로우다.[^1]
- `git fetch` vs `git pull`: fetch는 원격 변경사항을 가져오되 병합하지 않음. pull = fetch + merge이며, 설정에 따라 rebase로 합친다.[^1]
- `git merge` vs `git rebase`: merge는 지정한 브랜치를 현재 브랜치에 병합하고, rebase는 현재 브랜치의 커밋을 지정한 브랜치 끝에 다시 쌓는다. rebase는 이력을 바꾸므로 다른 사람이 쓰는 브랜치에는 쓰지 않는 것이 좋다. `-i` 옵션으로 커밋을 합치거나 메시지를 고칠 수 있다.[^1]
- `-u` 옵션: 최초 push 시 `git push -u origin main`으로 업스트림 설정 후, 이후 `git push`만으로 동작.[^1]
- clone vs fork: clone 또는 fork 후 commit 시 원본 레포로 merge되어야 GitHub 잔디가 심어진다. 이를 피하려면 `download zip` + 새 레포 방식을 사용.[^1]

## Examples / Code

핵심 명령어 요약:

| 명령어 | 설명 |
|--------|------|
| `git init` | 현재 디렉토리를 Git 저장소로 초기화 |
| `git add .` | 현재 디렉토리 모든 변경사항 스테이징 |
| `git add -A` | 작업 디렉토리 전체 변경사항 스테이징 |
| `git commit -m "msg"` | 스테이징 상태를 저장소에 기록 |
| `git push -u origin main` | 원격 저장소에 push (업스트림 설정) |
| `git clone <url>` | 저장소 복제 (`origin` 자동 등록) |
| `git fetch` | 원격 변경사항 가져오기 (병합 X) |
| `git pull` | fetch + merge (설정에 따라 rebase) |
| `git branch <name>` | 브랜치 생성 |
| `git checkout -b <name>` | 브랜치 생성 후 이동 |
| `git merge <branch>` | 브랜치 병합 |
| `git rebase -i <branch>` | 인터랙티브 리베이스 |

## Footnotes

[^1]: content/Tools/Git/2022-09-08-_Github_Github정리.md
