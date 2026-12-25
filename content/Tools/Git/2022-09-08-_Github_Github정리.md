---
title: '[Github]Github 정리'
date: 2022-09-08 02:35:29 +0900
tags:
- GitHub
draft: false
enableToc: true
description: "Git과 GitHub의 개념과 장점, 자주 쓰는 명령어, 저장소 생성과 clone, 협업 방법 정리"
summary: "Git은 로컬에서 버전을 관리하는 도구이고 GitHub는 그 저장소를 올려 공유하는 서비스이다. 작업 폴더에서 원격 저장소까지 변경이 이동하는 과정을 바탕으로 자주 쓰는 명령어, .gitignore, 저장소 연동, clone과 ZIP의 차이, 팀 협업 순서를 정리한다."
published: 2022-09-08 02:35:29 +0900
modified: 2026-12-26
categories:
- ETC
- Github
---
Git은 파일의 변경 이력을 기록하는 버전 관리 시스템이고, GitHub는 Git 저장소를 인터넷에 올려 공유하는 서비스이다. 보통 로컬 저장소에서 작업을 기록한 뒤 GitHub에 업로드한다.

## Git과 GitHub

- Git: 2005년 리누스 토르발스가 개발한 분산형 버전 관리 시스템(DVCS, Distributed Version Control System). 네트워크 없이 로컬에서 변경 사항을 추적하고 기록한다.
- GitHub: Git 저장소를 위한 웹 호스팅 서비스. 로컬에서 관리한 소스 코드를 올려 다른 사람과 공유한다.

혼자 쓸 때는 작업 내역을 시간순으로 확인하고, 원하는 시점으로 되돌리고, 수정한 이유를 남길 수 있다. 브랜치를 만들고 병합하기도 쉽다. 팀에서는 누가 어떤 작업을 했는지 확인하고, 여러 사람이 같은 소스를 고칠 때 생기는 충돌을 찾아 해결할 수 있다.

## 변경이 이동하는 과정

작업 폴더의 변경은 `git add`로 스테이징 영역에, `git commit`으로 로컬 저장소에, `git push`로 원격 저장소에 올라간다. 처음 보면 복잡하므로 대충 훑고, 아래 명령어를 읽은 뒤 다시 보는 것을 추천한다.

<p align="center">
<img width="900" alt="작업 폴더, 스테이지, 로컬 저장소, 원격 저장소 사이에서 git add, commit, push, pull, fetch, clone이 하는 일" src="https://t1.daumcdn.net/cfile/tistory/993CCF4B5F17C75211">
</p>

출처: [https://ux.stories.pe.kr/182 [UX 공작소:티스토리]](https://ux.stories.pe.kr/182)

## 자주 쓰는 명령어

| 명령어 | 설명 | 참고 |
|---|---|---|
| `git init` | 현재 디렉터리를 Git 저장소로 만든다 | `.git` 디렉터리가 생긴다 |
| `git add [경로]` | 변경 내용을 스테이징 영역에 추가한다 | 아래 옵션 표 참고 |
| `git commit -m "[메시지]"` | 스테이징 영역의 내용을 저장소에 기록한다 | |
| `git push [저장소명] [브랜치명]` | 로컬 커밋을 원격 저장소에 반영한다 | `-u`를 한 번 붙이면 이후 저장소명과 브랜치명을 생략할 수 있다 |
| `git clone [저장소 경로]` | 저장소를 복제한다 | 원격 저장소가 `origin`으로 등록된다. 특정 브랜치는 `git clone -b [브랜치명] [저장소 경로]` |
| `git fetch` | 원격의 변경을 가져오기만 하고 병합하지 않는다 | 검토한 뒤 병합할 수 있다 |
| `git pull` | 원격의 변경을 가져와 현재 브랜치에 합친다 | `fetch`와 `merge`를 이어서 한 것과 같다. 설정에 따라 `rebase`로 합친다 |
| `git branch [브랜치명]` | 브랜치를 만든다 | |
| `git checkout [브랜치명]` | 브랜치를 이동한다 | `-b`를 붙이면 만들면서 이동한다. `git switch`, `git switch -c`로도 할 수 있다 |
| `git merge [브랜치명]` | 지정한 브랜치를 현재 브랜치에 병합한다 | 같은 파일의 같은 부분을 고쳤으면 충돌(conflict)이 난다 |
| `git rebase [브랜치명]` | 현재 브랜치의 커밋을 지정한 브랜치 끝에 다시 쌓는다 | `-i`로 커밋을 합치거나 메시지를 고칠 수 있다 |

`git rebase`는 커밋을 새로 만들어 이력을 바꾼다. 이미 올려서 다른 사람이 쓰는 브랜치에는 쓰지 않는 것이 좋다.

`git add`는 옵션에 따라 범위가 다르다.

| 명령어 | 범위 |
|---|---|
| `git add [파일/디렉터리 경로]` | 지정한 파일이나 디렉터리 |
| `git add .` | 현재 디렉터리와 그 하위의 모든 변경. 상위 디렉터리는 포함하지 않는다 |
| `git add -A` | 작업 디렉터리 전체의 모든 변경 |
| `git add -p` | 변경 사항을 하나씩 보면서 추가할지 고른다 |

## 새 저장소 만들기

### 1. GitHub에서 저장소 생성

로그인한 뒤 Create a new repository를 선택한다.

<p align="center">
<img width="700" alt="GitHub의 새 저장소 생성 화면" src="https://user-images.githubusercontent.com/99532836/189163644-de0128ce-2302-4751-849b-6bab6f6755d3.png">
</p>

README.md는 저장소 첫 화면에 표시되는 글이다. 프로젝트 소개나 사용법을 적으며, 보통 마크다운으로 작성한다.

- [마크다운 사용법](https://gist.github.com/ihoneymon/652be052a0727ad59601)
- [뱃지 예시 github](https://github.com/Ileriayo/markdown-badges)

.gitignore에는 백업 파일, 로그, 컴파일 결과물처럼 Git에서 제외할 파일을 적는다. 보통 최상위 디렉터리에 두며, 하위 디렉터리에 두면 그 아래에만 적용된다. 이미 추적 중인 파일에는 적용되지 않으므로 `git rm --cached [파일]`로 추적을 먼저 해제한다. 비밀번호나 API 키가 든 파일은 첫 커밋 전에 적어 둔다. 한 번 올린 비밀 값은 파일을 지워도 이력에 남으므로 폐기하고 새로 발급해야 한다.

```gitignore
# : comments

# no .a files
*.a

# but do track lib.a, even though you're ignoring .a files above
!lib.a

# only ignore the TODO file in the current directory, not subdir/TODO
/TODO

# ignore all files in the build/ directory
build/

# ignore doc/notes.txt, but not doc/server/arch.txt
doc/*.txt

# ignore all .pdf files in the doc/ directory
doc/**/*.pdf
```

### 2. 로컬 디렉터리와 연결

터미널에서 `cd [디렉터리 주소]`로 연결할 디렉터리로 이동한 뒤 GitHub가 안내하는 명령을 실행한다. 아래 화면은 저장소를 만들 때 README를 추가하지 않은 경우에 나타난다.

<p align="center">
<img width="900" alt="빈 저장소를 만든 뒤 GitHub가 보여 주는 연결 명령" src="https://user-images.githubusercontent.com/99532836/189167753-88a267a5-5243-4d97-a108-f7983e551fb7.png">
</p>

```bash
git init                                # 현재 디렉터리를 Git 저장소로 변환(.git 디렉터리 생성)
git add README.md                       # README.md 파일을 스테이징 영역에 추가
git commit -m "first commit"            # "first commit" 메시지로 커밋
git branch -M main                      # 현재 브랜치 이름을 main으로 변경
git remote add origin [repository 주소]  # 원격 저장소 추가
git push -u origin main                 # GitHub에 반영
```

예전에는 기본 브랜치 이름으로 master를 썼지만 main으로 바뀌는 추세이다.

## 저장소 내려받기

<p align="center">
<img width="900" alt="GitHub 저장소의 Clone or download 메뉴에 있는 Download ZIP과 주소 복사 버튼" src="https://t1.daumcdn.net/cfile/tistory/9913EE3C5F17C75214">
</p>

출처: [https://ux.stories.pe.kr/182 [UX 공작소:티스토리]](https://ux.stories.pe.kr/182)

- Download ZIP: 현재 파일만 압축해서 내려받는다.
- git clone: 파일과 커밋 이력을 함께 받고, 원격 저장소가 연결된 로컬 저장소를 만든다.

평소에는 `git clone`을 추천한다. 다만 Git 저장소 안에 다른 저장소를 clone하고 `git add`를 하면 `adding embedded git repository` 경고가 나오고, 안쪽 저장소의 파일은 커밋에 포함되지 않는다. 용도에 따라 다음처럼 처리한다.

- 파일만 필요하면 ZIP으로 받거나, clone한 폴더 안의 `.git`을 지운다. `.git`을 지우면 그 저장소의 이력과 올리지 않은 커밋도 사라진다.
- 다른 저장소와 계속 연결해 두려면 [서브모듈](https://git-scm.com/book/en/v2/Git-Tools-Submodules)로 추가한다.

## 팀 프로젝트 협업

1. 팀 리더가 환경 설정과 대략적인 구성이 끝난 프로젝트를 GitHub에 올린다.
2. 팀원이 `git clone`으로 복제한다.
3. 필요하면 브랜치를 만들어 각자 작업하고 메인 브랜치에 병합한다.
