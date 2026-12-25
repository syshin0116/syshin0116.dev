---
title: "Cursor Project Rules"
tags:
  - Cursor
  - AI
  - coding-assistant
  - project-rules
  - configuration
  - agent
  - Pattern
summary: "Cursor의 Project Rules 시스템은 .cursor/rules/ 디렉터리에 YAML frontmatter가 붙은 `.mdc` 파일로 파일 패턴별 AI 동작 규칙을 정의한다. 구버전 .cursorrules 파일보다 유연하고 버전 관리가 가능하며, 팀 코딩 컨벤션 표준화에 효과적이다."
sources:
  - content/Tools/Cursor-Project-Rules.md
status: seedling
confidence: medium
reviewed: null
created: 2026-04-26
updated: 2026-12-25
draft: false
---

## Key Claims

- Cursor Rules for AI는 두 가지 방식으로 구현된다: Project Rules(`.cursor/rules/` 디렉터리)와 User Rules(작성 당시 Global Rules, 앱 설정).[^1]
- Project Rules는 glob 패턴으로 적용 대상 파일을 지정하고, 매칭 파일 참조 시 자동 첨부된다. 일반 파일이므로 Git 버전 관리 가능.[^1]
- Project Rules의 주요 속성: 의미론적 설명, 파일 패턴 매칭, 자동 첨부, `@file` 파일 참조, 여러 규칙 연결.[^1]
- 규칙 파일의 확장자는 `.mdc`이며 `.md` 파일은 규칙으로 읽지 않는다. 새 규칙은 작성 당시 `Cmd+Shift+P` → "New Cursor Rule"로 만들었고, 2026년 12월 기준 문서는 `/create-rule`을 안내한다.[^1]
- Cursor는 2026년 11월 30일 Grok Build로 이름이 바뀌었지만 규칙 폴더는 그대로 `.cursor/rules`다.[^1]
- User Rules는 출력 언어, 응답 길이처럼 모든 프로젝트에 항상 적용할 규칙에 사용한다.[^1]
- 구버전 `.cursorrules` 파일은 제거 예정(deprecated)이며 Project Rules로 마이그레이션을 권장한다.[^1]
- 커뮤니티 리소스: [awesome-cursorrules](https://github.com/PatrickJS/awesome-cursorrules)에 React, Next.js, FastAPI, TypeScript 등 다양한 스택별 규칙 모음이 있다.[^1]

## Examples / Code

React 컴포넌트 규칙 예시:

```
// .cursor/rules/react-components.mdc
---
description: React 컴포넌트 작성 규칙
globs: **/*.tsx, **/*.jsx
alwaysApply: false
---

React 컴포넌트를 작성할 때 다음 규칙을 따른다:
1. 함수형 컴포넌트만 사용한다
2. React.memo()를 활용하여 성능을 최적화한다
3. 모든 props는 명시적 타입을 가져야 한다
4. hooks는 컴포넌트 상단에 배치한다
```

자동 생성 파일 처리:

```
// .cursor/rules/proto-files.mdc
---
description: protobuf 생성 파일 수정 금지
globs: **/*_pb2.py
alwaysApply: false
---

이 파일은 자동 생성되므로 직접 수정하지 말고,
원본 .proto 스키마를 수정한 후 재생성해야 한다.
```

## Footnotes

[^1]: content/Tools/Cursor-Project-Rules.md
