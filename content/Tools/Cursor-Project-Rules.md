---
title: Cursor Project Rules로 AI 코딩 어시스턴트 맞춤화하기
date: 2025-04-07
tags:
- Cursor
- AI
- coding-assistant
- project-rules
- cursor-ai
draft: false
enableToc: true
description: "Cursor의 Project Rules로 프로젝트와 파일 패턴별 AI 지침을 나누는 방법을, 규칙 유형 선택 기준과 .mdc 예시로 정리한다."
summary: "Cursor의 Project Rules는 .cursor/rules 폴더의 .mdc 파일로 AI 코딩 어시스턴트에 프로젝트별 지침을 주는 기능이다. 항상 적용, 파일 패턴, 설명 기반, 수동 호출 가운데 적용 방식을 고르는 기준과 프레임워크, 자동 생성 파일, 블로그 글에 쓰는 규칙 예시를 정리한다."
published: 2025-04-07
modified: 2026-12-25
---
같은 코딩 규칙을 대화마다 다시 설명하지 않으려면 규칙을 파일로 저장해 AI에 전달하면 된다. Cursor에서는 `.cursor/rules` 폴더의 Project Rules가 그 역할을 하고, 파일 패턴별로 다른 지침을 적용할 수 있다. 이 글은 규칙 유형을 고르는 기준과 작성 예시를 정리한다.

> [!note] 2026년 12월 기준
> Cursor는 2026년 11월 30일 [Grok Build로 이름이 바뀌었고](https://grok.com/news/cursor-is-now-grok-build), 문서도 옮겨 갔다. [새 문서](https://docs.grok.com/build/agents-window/rules)에서도 규칙 폴더는 그대로 `.cursor/rules`다.

## 규칙의 종류와 저장 위치

| 종류 | 적용 범위 | 위치 |
|---|---|---|
| Project Rules | 저장소 하나 | `.cursor/rules` 폴더의 `.mdc` 파일 |
| User Rules (작성 당시 Global Rules) | 내 모든 프로젝트 | 앱 설정 |
| `AGENTS.md` | 저장소 또는 하위 폴더 | 메타데이터 없는 마크다운 파일 |

Project Rules는 일반 파일이므로 Git으로 관리하고 팀과 공유할 수 있다. 파일 패턴별로 나눌 필요가 없는 지침이라면 `AGENTS.md` 하나로 충분하다. 규칙이 서로 충돌하면 Project Rules가 User Rules보다 우선한다. Team, Enterprise 요금제에서 쓰는 Team Rules는 둘보다 앞선다.

이전에는 프로젝트 루트에 `.cursorrules` 파일을 두었다. 작성 당시 Cursor 팀은 이 방식이 제거될 예정이라며 Project Rules로 옮기도록 권장했고, 2026년 12월 기준 규칙 문서에는 `.cursorrules` 설명이 없다.

## 적용 방식을 고르는 기준

규칙 파일은 frontmatter와 본문으로 이루어진다. `description`, `globs`, `alwaysApply` 값에 따라 규칙이 컨텍스트에 들어가는 시점이 달라진다.

| 유형 | frontmatter | 맞는 용도 |
|---|---|---|
| Always Apply | `alwaysApply: true` | 모든 대화에 필요한 짧은 원칙 |
| Apply to Specific Files | `globs` 지정 | 특정 확장자나 폴더에만 해당하는 규칙 |
| Apply Intelligently | `description`만 지정 | AI가 설명을 보고 필요할 때 불러올 지침 |
| Apply Manually | 셋 다 지정하지 않음 | `@규칙이름`으로 직접 부르는 작업 절차 |

항상 적용하는 규칙은 대화마다 컨텍스트를 차지한다. 특정 파일에만 필요한 내용은 `globs`로 분리하는 편이 낫다. 공식 문서는 규칙 하나를 500줄 이하로 유지하고, 스타일 가이드 전체를 복사하는 대신 린터를 쓰라고 권한다.

본문에서는 `@파일이름`으로 다른 파일이나 규칙을 참조할 수 있다. 긴 설명을 옮겨 적지 않고 기준이 되는 파일을 가리킬 때 쓴다.

## 규칙 만들기

작성 당시에는 명령 팔레트를 사용했다.

1. `Cmd + Shift + P` 단축키로 명령 팔레트 열기
2. "New Cursor Rule" 명령 선택
3. 규칙 내용 작성 및 저장

2026년 12월 기준 문서는 에이전트에 `/create-rule`을 입력하거나, Customize → Rules에서 프로젝트 옆의 New를 누르는 방법을 안내한다. 파일을 직접 만들 때는 확장자를 `.mdc`로 해야 한다. `.md` 파일은 규칙으로 읽지 않는다.

## 작성 예시

### 프레임워크 규칙

React 컴포넌트 파일을 다룰 때만 적용한다.

```markdown
---
description: React 컴포넌트 작성 규칙
globs: **/*.tsx, **/*.jsx
alwaysApply: false
---

React 컴포넌트를 작성할 때 다음 규칙을 따라야 한다:
1. 함수형 컴포넌트만 사용한다
2. React.memo()를 활용하여 성능을 최적화한다
3. 모든 props는 명시적 타입을 가져야 한다
4. hooks는 컴포넌트 상단에 배치한다
```

### 자동 생성 파일 보호

protobuf는 `.proto` 스키마에서 코드를 생성한다. 수정을 막을 대상은 [생성된 파일](https://protobuf.dev/getting-started/pythontutorial/)이므로 `globs`에도 그 파일의 패턴을 적는다.

```markdown
---
description: protobuf 생성 파일 수정 금지
globs: **/*_pb2.py
alwaysApply: false
---

이 파일은 자동 생성되므로 직접 수정하지 말고,
원본 .proto 스키마를 수정한 후 재생성해야 한다.
```

### UI 컴포넌트 패턴

```markdown
---
description: UI 컴포넌트 개발 패턴
globs: components/ui/**/*.tsx
alwaysApply: false
---

UI 컴포넌트 개발 시 다음 패턴을 따른다:
1. 컴포넌트는 atomic design 원칙을 따른다
2. 모든 스타일은 tailwind CSS를 사용한다
3. 접근성(a11y) 지침을 준수한다
4. 다크 모드 지원을 위한 색상 변수를 사용한다
```

### 백엔드 아키텍처

```markdown
---
description: 백엔드 코드 작성 규칙
globs: api/**, server/**
alwaysApply: false
---

백엔드 코드 작성 시 다음 규칙을 따른다:
1. Repository 패턴을 사용한다
2. 의존성 주입을 활용한다
3. 예외 처리는 try-catch 블록으로 명시적으로 처리한다
4. 모든 외부 API 호출은 재시도 메커니즘을 구현한다
```

### 블로그 글 형식

코드가 아닌 문서에도 규칙을 적용할 수 있다. 다음은 Quartz 기반이던 이 블로그의 글 형식을 맞추려고 만든 예시다.

````markdown
---
description: 블로그 포스트의 형식과 말투
globs: content/**/*.md
alwaysApply: false
---

이 블로그 포스트 작성 시 다음 형식과 규칙을 따라야 한다:

1. 프론트매터 형식:
```yaml
---
title: [제목] (한국어)
date: YYYY-MM-DD
tags: 관련-키워드, 소문자-하이픈-구분
draft: false
enableToc: true
description: 본문 내용 간결 요약(문장형식)
published: YYYY-MM-DD
modified: YYYY-MM-DD
---
```

2. 시작 부분에 summary 블록 추가:
```markdown
> [!summary]
>
> 본문 요약
```

3. 본문 구조:
- 내용에 맞는 자연스러운 섹션 구성
- 주요 섹션은 ## 사용
- 하위 섹션은 ### 사용
- 관련된 다른 글이나 개념에 [[파일명]] 형식으로 백링크 추가
- 코드 블록에는 언어명 표기
- 중요 참고사항은 >[!Note] 블록
- 각 주요 섹션 사이 --- 구분선 사용

4. 말투:
- '-입니다' 스타일 대신 '-이다' 스타일로 작성

5. 결론 섹션 포함:
- 내용 요약
- 활용 방안 제시
- 관련 문서 백링크

6. 카테고리별 문서 연결:
- 관련 주제가 있는 경우 content/AI/, content/Dev/, content/Tools/ 등의 관련 문서에 백링크 연결
````

기술 글에만 필요한 코드 예제 규칙은 별도 파일로 나눴다.

````markdown
---
description: 기술 글의 코드 예제 작성 규칙
globs: content/Dev/**/*.md, content/Tools/**/*.md
alwaysApply: false
---

코드 예제 작성 시 다음 규칙을 따른다:

1. 모든 코드 블록은 언어 명시: javascript, python 등
2. 코드에 충분한 주석 포함
3. 실행 가능한 완전한 예제 제공
4. 복잡한 코드는 단계별로 설명
5. 코드 실행 결과도 함께 제시
````

## 모든 프로젝트에 적용할 User Rules

출력 언어나 응답 길이처럼 프로젝트와 무관한 선호는 User Rules에 둔다. 작성 당시 경로는 Cursor 설정의 'General' > 'Rules for AI'였고, 2026년 12월 기준으로는 Customize → Rules다.

```
항상 다음 규칙을 따른다:
1. 코드는 항상 한글 주석을 포함한다
2. 응답은 간결하게 작성한다
3. 솔루션을 제시할 때 항상 최소한 하나의 대안도 함께 제공한다
4. 최신 ECMAScript 문법을 사용한다
```

## 참고할 규칙 모음

[awesome-cursorrules](https://github.com/PatrickJS/awesome-cursorrules) 저장소에 React, Next.js, Vue, FastAPI, Django, Flutter, SwiftUI, Tailwind 등 기술 스택별 규칙이 모여 있다. 그대로 복사하기보다 AI가 같은 실수를 되풀이할 때 필요한 항목만 골라 추가하는 편이 관리하기 쉽다.
