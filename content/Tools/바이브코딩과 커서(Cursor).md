---
title: 바이브코딩과 커서(Cursor)
date: 2025-06-02
tags:
- 데블챌
- 데이터블로그
- 챌린지
- 바이브코딩
- Cursor
- AI코딩
- 개발도구
draft: false
enableToc: true
description: "바이브코딩의 개념과 한계, Cursor의 규칙 파일과 @ 멘션, MCP 활용법을 업스테이지 세미나 내용과 직접 써 본 경험으로 정리한다."
summary: "바이브코딩은 원하는 것을 자연어로 설명하고 구현을 AI 코딩 에이전트에 맡기는 개발 방식이다. 처음 써 보는 NextJS와 React로 배포까지 마친 경험, 업스테이지 세미나에서 소개한 Cursor 사용 수준 5단계, 규칙 파일과 @ 멘션, MCP 활용법을 정리한다. Cursor는 2026년 11월 30일 Grok Build로 이름이 바뀌었다."
published: 2025-06-02
modified: 2026-12-25
---
바이브코딩(Vibe Coding)은 개발자가 코드를 직접 짜는 대신 AI 코딩 에이전트에 자연어로 원하는 것을 설명하고 구현을 맡기는 개발 방식이다. 나는 이 방식으로 처음 써 보는 NextJS와 React 프로젝트를 배포까지 마쳤다. 이 글은 그 경험과 바이브코딩의 한계, 대표 도구인 Cursor의 기능과 MCP 활용법을 정리한다.

> [!note] 2026년 12월 기준
> Cursor는 2026년 11월 30일 [Grok Build로 이름이 바뀌었다](https://grok.com/news/cursor-is-now-grok-build). 발표문은 앱의 핵심 사용 경험은 그대로라고 설명한다. 본문은 작성 당시 이름인 Cursor를 쓰고, 달라진 기능은 해당 절에 덧붙였다.

## 바이브코딩의 정의

전 Tesla AI 디렉터이자 OpenAI의 설립 멤버인 Andrej Karpathy가 [2025년 2월 X에 올린 글](https://x.com/karpathy/status/1886192184808149383)에서 처음 쓴 용어다. "코딩에 별로 공수를 들이지 않고 LLM에게 다 시켜서 바이브대로 간다"는 뜻으로, Cursor 같은 도구와 LLM의 코딩 능력이 함께 좋아지면서 가능해졌다.

> [!info] Andrej Karpathy: 
> "There's a new kind of coding I call "vibe coding", where you fully give in to the vibes, embrace exponentials, and forget that the code even exists. It's possible because the LLMs (e.g. Cursor Composer w Sonnet) are getting too good. Also I just talk to Composer with SuperWhisper so I barely even touch the keyboard. I ask for the dumbest things like "decrease the padding on the sidebar by half" because I'm too lazy to find it. I "Accept All" always, I don't read the diffs anymore. When I get error messages I just copy paste them in with no comment, usually that fixes it. The code grows beyond my usual comprehension, I'd have to really read through it for a while. Sometimes the LLMs can't fix a bug so I just work around it or ask for random changes until it goes away. It's not too bad for throwaway weekend projects, but still quite amusing. I'm building a project or webapp, but it's not really coding - I just see stuff, say stuff, run stuff, and copy paste stuff, and it mostly works."

Karpathy의 원래 정의는 diff를 읽지 않고 모두 수락하는 방식이고, 그가 든 용도도 쓰고 버릴 주말 프로젝트다. 요즘은 AI 에이전트와 대화하며 개발하는 방식 전반을 바이브코딩이라 부르기도 한다. 이 글도 넓은 뜻으로 쓴다. 반복적인 구현과 오류 수정은 AI에 맡기고, 개발자는 문제 해결과 설계에 집중하는 방식이다.

## 바이브코딩의 장점과 한계

### 장점

- 반복적인 코드 작성을 자동화해 개발 속도가 빨라진다.
- 프로그래밍 경험이 적은 사람도 소프트웨어를 만들어 볼 수 있다.
- 익숙하지 않은 라이브러리나 프레임워크로도 개발을 시작할 수 있다.
- 아이디어를 프로토타입으로 만드는 시간이 짧아진다.

### 처음 쓰는 기술 스택으로 배포까지

나는 Java 기반의 Spring과 Python 기반의 FastAPI, Flask를 주로 써 왔다. 바이브코딩으로 처음 NextJS와 React를 써 봤고, CI/CD 설정부터 환경 구성, 최종 배포까지 한 번에 마쳤다.

프론트엔드는 HTML, CSS, JavaScript만 알고 있었다. Cursor 에이전트와 협업하면서(때로는 싸움처럼 느껴지기도 했다) 컴포넌트 생성과 관리, 상태 관리, SSR(Server-Side Rendering), CSR(Client-Side Rendering) 같은 개념을 익히고 동시에 구현해 볼 수 있었다.

회사에서 진행한 프로젝트는 보안상 공개할 수 없지만, 비슷한 방식으로 개발 중인 프로젝트로 [HostIt](https://hostit-web.vercel.app/)이 있다. 누구나 MCP 도구를 조합하고, 사용하고, 공유할 수 있는 오픈 소스 플랫폼이다. 바이브코딩이 없었다면 새로운 기술 영역에 도전하기가 훨씬 어려웠을 것이다.

![HostIt 랜딩 페이지. "Anyone can easily use and share AI tools"라는 문구와 Get Started, Explore Tools 버튼이 있다](https://i.imgur.com/Zg7JMSX.png)

### 한계

![영화 장면에 "Say vibe coding one more time" 문구를 넣은 밈과 비슷비슷한 AI 앱 빌더 화면을 모은 이미지](https://i.imgur.com/eNUbD6f.png)

- AI에 지나치게 의존하면 문제 해결 능력이 약해지고 기본 원리를 이해하지 못한 채 넘어갈 수 있다.
- 생성된 코드가 어떻게 동작하는지 파악하지 못한 상태로 쌓일 수 있다.
- 생성된 코드에 품질 문제나 보안 취약점이 있을 수 있다.

보안 문제는 조사 결과로도 나타난다. Veracode가 100개가 넘는 LLM으로 Java, Python, C#, JavaScript 코드를 생성해 검사한 [2025년 보고서](https://www.veracode.com/resources/genai-code-security-report/)에서는 코드 샘플의 45%가 보안 테스트를 통과하지 못했다. 인증, 결제, 개인정보를 다루는 코드는 생성된 diff를 직접 검토해야 한다.

## Cursor의 특징

![Cursor 로고](https://media.beehiiv.com/cdn-cgi/image/fit=scale-down,format=auto,onerror=redirect,quality=80/uploads/asset/file/4d55a7c5-055b-4429-91a9-fc5a7717b22e/Court_Rules_Against_AI_Artwork___1_.gif?t=1725288411)

Cursor는 VS Code의 오픈소스 버전을 포크해 만든 AI 코딩 도구다. 업스테이지의 하현수 개발자님은 테마, 익스텐션, 키바인딩 같은 기존 설정을 그대로 가져올 수 있어 VS Code 사용자의 진입 장벽이 낮다고 설명한다.

초기 GitHub Copilot이 자동 완성과 코드 제안에 초점을 맞췄다면, Cursor는 프로젝트 전체의 컨텍스트와 파일 간 관계를 파악해 여러 파일을 함께 생성하고 수정한다. 주요 기능은 다음과 같다.

- 자연어 명령으로 코드 생성, 맥락을 반영한 자동 완성
- `@` 멘션으로 폴더 전체를 참조하고 여러 파일을 함께 수정
- 리팩토링 제안, 잠재적 버그 식별, 성능 최적화 제안
- 대화하며 코드를 설명받고 문서화

같은 용도의 도구로는 다음이 있다.

- GitHub Copilot: GitHub와 OpenAI가 공동 개발한 도구로, 여러 IDE에 통합해 쓴다.
- Codeium: 여러 IDE에 통합해 쓰며 무료 버전도 있다. 이후 Windsurf를 거쳐 2026년 12월 기준 이름은 [Devin Desktop](https://devin.ai/desktop)이다.
- Tabnine: 머신러닝 기반 코드 자동 완성 도구로, 작업 패턴을 학습해 제안한다.

## 업스테이지의 Cursor 활용 사례

[업스테이지 커서 세미나](https://www.youtube.com/live/-Efpu0hdRMc)에서 하현수 개발자님이 소개한 내부 인터뷰 결과에 따르면, 업무에서 Cursor에 의존하는 정도를 5점 만점에 4~5점으로 답한 사용자가 대다수였다. "Cursor 없으면 차라리 연차를 쓰겠다"는 농담도 나왔다고 한다. 주요 활용 사례는 다음과 같다.

- 간단한 POC나 데모 빠르게 구현
- 오픈소스 분석 및 수정 (코드 이해 없이도 가능)
- 러스트와 같이 익숙하지 않은 언어로 작업할 때
- README와 같은 문서 작성
- 테스트 코드 자동 생성
- 반복적인 API 연동 작업 자동화

### Cursor 사용 수준 5단계

세미나에서는 Cursor 사용 수준을 5단계로 나눴다. 컨텍스트를 직접 골라 넣기 시작하면 3단계, 규칙과 인덱싱 범위까지 관리하면 4단계, MCP로 기능을 확장하면 5단계다.

![Cursor 사용자 레벨 발표 자료. Level 1 기본 코딩, Level 2 Copilot 활용 수준, Level 3 Cursor Agent 활용, Level 4 Cursor 전문가, Level 5 MCP 연동을 통한 Agent 활용](https://i.imgur.com/iU0HQDl.png)

나는 Level 3인 것 같다. `@` 기능과 `Agent` 기능은 활발히 사용하지만, `cursorrules`는 쓰긴 하되 적극적으로 활용하지는 않는다. `cursorignore`는 지금까지 써 볼 생각이 없었는데, 큰 프로젝트, 특히 monorepo 구조에서 AI가 불필요하게 참조하는 파일을 제한하는 데 유용할 것 같다.

사실 고백하자면, 이 블로그 글도 커서로 작성하고 있다ㅎㅎ

![Cursor에서 이 글의 마크다운 파일을 열고 오른쪽 에이전트 창으로 경험담을 추가하는 화면](https://i.imgur.com/ucwHctO.png)

## Cursor에 컨텍스트를 주는 방법

### 규칙 파일

Rules는 Cursor가 사용하는 LLM에 전달하는 프롬프트로, 프로젝트의 기술 스택, 폴더 구조, 코딩 컨벤션 등을 적는다.

- 유저 Rules: 계정에 로그인하면 모든 프로젝트에 적용되는 개인 설정
- 프로젝트 Rules: `.cursor/rules/` 아래의 `.mdc` 파일로, 특정 프로젝트에만 적용되는 설정

프로젝트 Rules를 Git 저장소에 포함시키면 모든 팀원이 같은 프롬프트로 작업할 수 있다. 적용 방식과 작성 예시는 [[Cursor-Project-Rules|Cursor Project Rules 글]]에 정리했다.

### `.cursorignore`

Cursor는 코드베이스를 이해하기 위해 각 코드 파일을 인덱싱하는데, 불필요한 파일이나 데이터 파일이 인덱싱되면 부정확한 답변이 나올 수 있다. 프로젝트 루트에 `.cursorignore` 파일을 만들고 `.gitignore`와 같은 문법으로 제외할 파일을 적는다.

`.cursorignore`에 적은 파일은 에이전트와 자동 완성, `@` 멘션에서도 접근이 막힌다. 다만 에이전트가 실행하는 터미널과 MCP 도구의 접근까지는 막지 못하므로([공식 문서](https://docs.grok.com/build/agents-window/reference/ignore-file)), 비밀 값을 보호하는 유일한 수단으로 쓰면 안 된다.

### `@` 멘션

`@` 기호로 필요한 컨텍스트를 직접 지정한다. Cursor에서 가장 유용한 기능 중 하나다.

| 멘션 | 용도 |
|---|---|
| `@폴더명` | 폴더를 통째로 컨텍스트에 추가 |
| `@docs` | 공식 문서를 바탕으로 답변. "Add New Doc" 버튼으로 문서 링크와 프리픽스를 등록 |
| `@web` | IDE를 벗어나지 않고 웹 검색 |
| `@URL` | 기술 블로그 같은 특정 웹페이지를 컨텍스트로 추가 |

예를 들어 `@폴더명`을 추가하고 "이 에어플로우 DAG에서 문제 생기면 슬랙 알람 보내기 기능을 추가하고 싶어"라고 요청하면, Cursor가 그 폴더에서 관련 코드를 찾아 알람 기능을 추가한다. `@docs`는 환각을 줄이고 최신 라이브러리에 맞는 코드를 만드는 데 도움이 된다.

2026년 12월 기준 [공식 문서의 멘션 목록](https://docs.grok.com/build/agents-window/agent/prompting)에는 파일과 폴더, 터미널 출력, 이전 대화, Git diff, 브라우저가 있고 `@docs`와 `@web`은 없다.

### 설정

작성 당시 성능 향상에 중요하다고 본 설정이다. 이름과 위치는 버전에 따라 다르다.

- Include Project Structure: 프로젝트 폴더 구조를 자동으로 컨텍스트에 포함 (베타)
- Large Context: 컨텍스트 길이를 증가시켜 더 많은 코드 파일 이해
- Web Search Tool: 모델이 모르는 정보를 웹 검색으로 보완
- 모델 설정: Claude 4.1 또는 Sonnet 3.7 Thinking으로 설정하면 정확도가 크게 향상

## MCP로 외부 도구 연결하기

5단계 활용의 바탕인 MCP(Model Context Protocol)는 앤트로픽(Anthropic)이 제시한 표준 프로토콜이다. LLM 호스트(Cursor, Claude)와 외부 애플리케이션(슬랙, Gmail, 캘린더 등)을 연결하므로, 에이전트가 데이터베이스 테이블을 만들거나 슬랙에 메시지를 보낼 수 있다. 자세한 구조는 [[MCP(Model Context Protocal)]]에서 다룬다.

세미나에서는 TaskMaster MCP를 인기 있는 도구로 소개했다. PM 역할을 맡아 요구사항 명세서를 작업으로 나누고 우선순위를 정하는 도구다. 직접 써 보니 효과는 기대보다 작았다. 다만 접근 방식은 내가 프로젝트를 시작할 때 하는 일과 비슷하다. 나도 먼저 커서와 대화하며 다음과 같은 문서를 정리해 둔다.

![docs 폴더의 파일 목록. 보고서 관리 및 공유, 비로그인 사용자 데모 아이디어, 요구사항명세서, 파일시스템 설계, 프로젝트 개요서, 화면 구조 문서가 있다](https://i.imgur.com/SEhAd9W.png)

내게는 이 문서를 참고하며 커서로 코딩하는 방식이 더 효율적이었다.

내가 개발자들에게 추천하는 MCP는 [Context7](https://smithery.ai/server/@upstash/context7-mcp)이다. 라이브러리나 프레임워크의 최신 문서를 직접 참조하므로 오래된 API로 코드를 짜는 일을 줄여 준다. Smithery 링크는 2026년 12월 기준 열리지 않으니 [Context7 저장소](https://github.com/upstash/context7)를 참고하면 된다.

## 앞으로의 전망

나는 바이브코딩 도구가 산업이나 도메인별로 전문화되고, 설계부터 배포까지 AI가 지원하는 환경이 만들어질 것으로 예상한다. 코딩 교육도 문법 학습에서 AI와 협업하는 방식으로 옮겨 가고, AI와의 상호작용에 맞춘 새로운 프로그래밍 언어가 나올 가능성도 있다.

AI를 활용해 자신의 워크플로우를 정의할 수 있는 사람과 그렇지 못한 사람의 생산성 차이는 압도적으로 벌어질 것이다. 코딩에 들이는 시간을 줄이고 구조 설계와 도구 활용법을 고민하는 것이 개발자의 중요한 역량이 된다고 본다.

## 참고 자료
- [Cursor 공식 웹사이트](https://cursor.sh/)
- [업스테이지 커서 세미나](https://www.youtube.com/live/-Efpu0hdRMc)
- [Smithery Context7](https://smithery.ai/server/@upstash/context7-mcp) 
- [Vibe-Coding Wikipedia](https://en.wikipedia.org/wiki/Vibe_coding)
- [What is vibe coding?](https://www.ibm.com/think/topics/vibe-coding)

> [!info]
> 이 글은 [[데블챌 데이터 블로그 챌린지]] 참여 글입니다.
