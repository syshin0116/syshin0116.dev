---
title: Obsidian to Notion 자동화 가이드
date: 2024-03-09
tags:
- obsidian
- notion
- automation
- markdown
- workflow
- productivity
draft: false
enableToc: true
description: "Obsidian에서 쓴 개인 문서를 협업용 Notion에 올리기 위해 Share to Notion 플러그인을 설치하고 Notion API와 데이터베이스를 연결하는 방법을 정리한다."
summary: "Obsidian에서 작성한 문서를 Notion 협업 페이지에 복사해 붙이는 반복 작업을 Share to Notion 플러그인으로 줄이는 방법을 정리한다. Notion API 통합과 데이터베이스를 만들어 플러그인에 연결하면 버튼 한 번으로 노트를 올릴 수 있다. 저장할 때마다 동기화되는 방식은 아니며, 내부 링크는 변환되지 않고 이미지는 따로 업로드해야 한다."
published: 2024-03-09
modified: 2026-12-26
---
개인 문서는 Obsidian에, 협업 문서는 Notion에 쓰는 편이다. 둘 다 Markdown을 지원해 Obsidian의 글을 Notion에 복사해 붙일 수 있지만, 매번 반복하기는 번거롭다. Share to Notion 플러그인을 쓰면 버튼 한 번으로 노트를 Notion 데이터베이스에 올릴 수 있다. 저장할 때마다 자동으로 동기화되는 방식은 아니어서 올릴 노트를 직접 골라야 한다.

Obsidian은 이미 개인 GitHub, GitHub Actions와 연동해 쓰고 있었고, 이번에는 협업용 Notion과 연동하려고 한다.

검색해 보니 공감 가는 글이 많았다. 대체로 Notion은 협업이나 미디어 임베딩에, Obsidian은 그 외 작업에 유용하다는 의견이 많았다. 확장이 많은 VS Code까지 함께 쓰는 사람도 가끔 보였다.

- [3 Proven Ways to Use Notion with Obsidian](https://bloggingx.com/use-notion-with-obsidian/)

## 1. Share to Notion 플러그인 설치

Obsidian의 Community plugins에서 [Share to Notion](obsidian://show-plugin?id=obsidian-to-notion)을 검색해 설치한다([GitHub 저장소](https://github.com/EasyChris/obsidian-to-notion)).

![Obsidian 플러그인 검색에서 Share to Notion을 선택한 화면](https://i.imgur.com/23at9Dw.png)

설치한 뒤 Community plugins 목록에서 활성화한다.

![설치된 플러그인 목록에서 Obsidian shared to Notion을 켠 화면](https://i.imgur.com/l3gusTE.png)

## 2. Notion API 통합 생성

[Notion 개발자 문서](https://developers.notion.com/docs/create-a-notion-integration)를 참고했다.

https://www.notion.so/my-integrations 에서 새 API 통합을 만든다.

![Notion의 My integrations 화면에서 새 통합을 만드는 과정](https://files.readme.io/90c7d2e-integration.gif)

만든 통합의 시크릿을 복사한다. 이 값으로 연결된 페이지를 읽고 쓸 수 있으므로 외부에 공개하지 않는다.

![API 통합 설정의 시크릿 메뉴에서 가려진 시크릿을 보여 주는 화면](https://i.imgur.com/HXqGQFj.png)

## 3. 데이터베이스 준비와 권한 부여

플러그인은 노트를 Notion 데이터베이스의 항목으로 올린다. [플러그인 README](https://github.com/EasyChris/obsidian-to-notion#readme)에 따라 다음과 같이 준비한다.

1. Notion에 새 페이지를 만들고 전체 페이지 데이터베이스를 추가한다.
2. 첫 번째 속성의 이름을 `Name`으로 한다. 이름이 다르면 업로드에 실패한다.
3. 데이터베이스에 앞에서 만든 통합을 연결한다. 통합이 목록에 보이지 않으면 Notion에 다시 접속한다.

![Notion 페이지 메뉴에서 통합을 연결하는 과정](https://files.readme.io/fefc809-permissions.gif)

## 4. 플러그인 설정과 업로드

플러그인 설정에 시크릿(`NOTION_API_KEY`)과 데이터베이스 ID(`DATABASE_ID`)를 넣는다. 데이터베이스 ID는 주소에서 워크스페이스 이름과 `?v=` 사이의 값이다.

```text
https://www.notion.so/myworkspace/a8aec43384f447ed84390e8e42c2e089?v=...
                                  | --------- Database ID --------|
```

노트를 열고 업로드 버튼을 누르면 Notion에 올라가고, 노트에 공유 링크가 추가된다.

## 사용 전에 확인할 점

- `[[내부 링크]]`는 Notion 형식으로 변환되지 않는다.
- 로컬 이미지는 함께 올라가지 않는다. README는 이미지를 외부 저장소에 올리는 [Image Auto Upload](https://github.com/renmu123/obsidian-image-auto-upload-plugin) 플러그인을 함께 쓰도록 안내한다.
- 2026년 12월 기준 플러그인 저장소의 마지막 커밋은 2024년 4월이다. 이후 바뀐 Notion API와의 호환성은 작은 노트로 먼저 확인하는 편이 안전하다.
