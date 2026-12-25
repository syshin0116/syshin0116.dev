---
title: "Moonlight: AI 논문 리더 기본부터 Pro 고급 활용까지"
date: 2026-03-03
tags:
  - Moonlight
  - 논문읽기
  - AI도구
  - 리서치
  - 생산성
  - Tools
draft: false
enableToc: true
description: "논문 읽기에 익숙하지 않은 실무자를 위해 Moonlight 설치부터 기본 기능, Pro 플랜 활용, 스크리닝과 정독 순서까지 정리한다."
summary: "Moonlight는 논문을 읽는 화면 옆에서 AI가 설명, 번역, 요약, 참고문헌 탐색을 도와주는 크롬 확장 프로그램이다. 회사에서 지원받은 Pro 플랜을 쓰며 정리한 스크리닝, 정독, 리뷰 노트 작성 순서와 기능별 사용법, AI 설명을 검증해야 하는 이유, 내부 구조 추론을 담았다."
published: 2026-03-03
modified: 2026-12-25
---
나는 논문을 잘 읽지 못한다. 석사 과정을 밟지 않았고, 학부 때도 논문을 체계적으로 읽어본 경험이 많지 않다. 업무에서 최신 AI 기술을 따라잡으려고 arxiv 논문을 펼쳐놓고 멍하니 바라보는 일이 종종 있었다.

그러다 회사에서 [Moonlight](https://www.themoonlight.io/en) Pro 플랜을 지원해줬고, 꽤 쓸만한 방식을 찾아냈다. 먼저 요약과 하이라이트로 읽을 논문을 고르고, 고른 논문만 모르는 부분을 물어가며 정독한 뒤, 내가 이해한 내용을 AI에게 검토받는 순서다. 이 글은 이 순서와 필요한 기능을 정리한다.

## Moonlight 소개

Moonlight는 "AI Colleague for Research Papers"라는 슬로건을 가진 크롬, 엣지 브라우저 확장 프로그램이다. 논문 PDF를 열면 사이드바에서 다음 기능을 쓸 수 있다.

- 요약: 3줄 요약과 반 페이지 분량의 방법론 요약
- 설명: 선택한 문장, 수식, 표를 즉시 설명
- 번역: 문장이나 페이지 단위 번역 (원문과 번역 나란히 표시)
- AI 채팅: 논문 내용을 자유롭게 질문
- 스마트 인용: 참고문헌을 스크롤 없이 바로 미리보기
- 자동 하이라이트: 핵심 기여, 방법론, 결과를 AI가 자동 강조
- 어노테이션: 형광펜과 메모, 사이드바에 자동 정리

별도 앱 없이 브라우저에서 바로 쓸 수 있고, arXiv, Semantic Scholar, PubMed 등 웹에서 열리는 논문 PDF라면 어디서든 작동한다.

### 플랜 비교

2026년 12월 기준 [공식 요금표](https://www.themoonlight.io/en/pricing)의 내용이다. 연말 할인은 뺐다.

| 구분 | Free | Pro | Premium |
|------|------|-----|---------|
| 문서 수 | 주 3개 | 무제한 (2026년 3월 확인) | 무제한 (2026년 3월 확인) |
| 월간 결제 | \$0 | \$12 | \$59 |
| 연간 결제 시 월 환산 | \$0 | \$10 | \$49 |
| AI 모델 | Gemini 3.1 Flash Lite | Gemini 3 Flash, GPT-6 Luna, DeepSeek V4.1 Flash 추가 | Gemini 4 Hydrogen, GPT-6.2 Sol, Claude Opus 5.5, Claude Sonnet 5.5 추가 |

글을 처음 쓴 2026년 3월에는 UI에서 Gemini 2.5 Flash Lite, Gemini 2.5 Flash, Gemini 3 Flash, GPT-5 nano, GPT-5 mini를 고를 수 있었다. 모델 구성은 자주 바뀌므로 가입 전에 요금표를 확인하는 게 정확하다.

하루에 논문을 여러 편 훑어봐야 한다면 Free의 주 3개 제한은 금방 차기 때문에 Pro가 필요하다.

## 설치 및 초기 설정

1. [Chrome Web Store](https://chromewebstore.google.com/detail/moonlight-ai-colleague-fo/lhipdkibljepmfojllcfflfflhflcbgi) 또는 [Microsoft Edge Addons](https://microsoftedge.microsoft.com/addons/detail/ooehfalieoijnicnkjaghkkhamaalffn)에서 확장 프로그램을 설치한다.
2. 로컬에 저장된 PDF도 열고 싶다면 주소창에 `chrome://extensions`를 입력하고, Moonlight의 "파일 URL에 대한 액세스 허용"을 켠다.
3. 회사에서 Pro 코드나 팀 플랜 링크를 받았다면 그 방법으로 계정을 연결한다. 2026년 3월에는 새 계정에 1주일 무료 Pro 체험이 자동으로 적용됐다.

공개되지 않은 원고나 사내 문서를 열 때는 회사의 외부 서비스 사용 기준을 먼저 확인해야 한다. [개인정보처리방침](https://www.themoonlight.io/en/policy)은 업로드한 문서를 AWS 서울 리전에 두고 계정을 삭제할 때까지 보관한다고 적고 있다.

## 논문 한 편을 읽는 순서

```mermaid
flowchart TB
    A[논문 열기] --> B[스크리닝<br/>하이라이트, 3줄 요약, 채팅]
    B --> C{더 읽을 논문}
    C -->|아니오| D[패스]
    C -->|예| E[정독<br/>모르는 부분 설명, 번역]
    E --> F[리뷰 노트<br/>내 정리를 AI가 검토]
    F -->|틀린 부분 재확인| E
```

괄호 안의 시간은 대략적인 배분이다. 모든 논문을 정독하지 않고 스크리닝에서 거르는 것이 이 순서의 목적이다.

### 논문 스크리닝 (10분)

1. 자동 하이라이트 확인 (2분): 핵심 기여, 방법론, 결과를 빠르게 파악한다.
2. 3줄 요약 읽기 (1분): 논문이 주장하는 내용을 확인한다.
3. AI 채팅으로 물어보기 (5분): "이 논문 읽을 가치가 있어? 내가 [분야/업무] 하는 사람인데"
4. 인용 논문 미리보기 (2분): 관련 논문을 확인한다.

### 논문 정독 (30~60분)

논문은 보통 `Abstract → Introduction → Related Work → Method → Experiment → Conclusion` 순서다. 논문 읽기가 처음이라면 Abstract와 Conclusion부터 읽고 전체 맥락을 파악하는 편이 쉽다.

1. "이 논문 이해하려면 뭘 알아야 해?"라고 먼저 물어 배경 지식을 파악한다.
2. 섹션별로 읽으면서 모르는 부분은 드래그해 Explain으로 해결한다. 모르는 용어를 넘기지 않고 그 자리에서 확인하는 습관이 중요하다.
3. 방법론은 Method summary와 채팅 질문을 병행한다.
4. 표와 그래프를 선택해 "이 결과가 의미하는 게 뭐야?"라고 묻는다.
5. 중요한 부분은 형광펜과 메모로 남기고, 영어가 막히면 번역한다.

### 논문 리뷰 노트 작성 (15분)

1. 사이드바에서 어노테이션을 모두 확인한다.
2. Discussion에 내가 이해한 내용을 정리해서 입력한다.
3. "내가 정리한 내용 중 잘못 이해한 부분 있어?"라고 검토를 요청한다.
4. Obsidian 등 노트 앱으로 최종 정리를 옮긴다.

## 기본 기능 사용법

arXiv 등에서 논문 PDF 링크를 클릭하면 브라우저 오른쪽에 사이드바가 자동으로 열린다. 열리지 않으면 툴바의 Moonlight 아이콘을 클릭한다.

### 자동 하이라이트와 요약

자동 하이라이트는 기존 연구와 다른 점(노벨티), 방법론, 핵심 결과를 색으로 구분한다. 처음 보는 논문도 자동 하이라이트만 훑으면 80%를 파악할 수 있다. 사이드바 상단의 Summary 탭에서는 3문장 요약(3-line summary)과 반 페이지 분량의 방법론 요약(Method summary)을 볼 수 있다.

### 문장과 수식 설명

이해가 안 되는 부분을 드래그하면 팝업이 뜨고, "Explain"을 누르면 설명이 나온다.

```
예시 질문 결과:
- 복잡한 어텐션 메커니즘 수식 → "이건 쿼리와 키의 내적을 스케일링한 후 소프트맥스를 취하는 구조입니다..."
- 통계 용어 → "p-value < 0.05는 결과가 우연이 아닐 가능성이 95% 이상임을 의미합니다..."
```

위 예시의 두 번째 설명은 틀렸다. p-value는 가설이 참일 확률이나 데이터가 우연히 나왔을 확률을 뜻하지 않는다([미국통계학회 성명](https://www.amstat.org/asa/files/pdfs/p-valuestatement.pdf)). 자연스럽게 읽히는 설명도 틀릴 수 있으니, 결론의 근거로 쓸 내용은 원문이나 교과서로 확인해야 한다.

수식에 마우스를 올리면 LaTeX 형식으로 복사할 수 있다. Obsidian 노트나 코드에 수식을 옮길 때 직접 입력하는 수고를 덜어준다.

### 참고문헌 미리보기와 번역

본문의 `[12]` 같은 인용 번호에 마우스를 올리면 그 논문의 제목, 저자, 요약이 팝업으로 뜬다. 한국어로 읽고 싶은 부분은 선택한 뒤 Translate를 누르면 원문과 번역문을 나란히 볼 수 있고, 페이지 전체 번역도 가능하다.

## 고급 기능

### 논문 전체를 두고 대화하기

사이드바 채팅은 논문 전체를 컨텍스트로 삼는다. 다 읽기 전에 먼저 물어보고 내용을 파악하는 방식이 효율적이다.

```
"이 논문의 핵심 contribution이 뭐야?"
"기존 방법들과 비교해서 어떤 점이 다른 거야?"
"이 방법의 한계나 약점은 뭐야?"
"실험 세팅에서 특이한 점이 있어?"
"이 논문이 전제로 깔고 있는 배경 지식이 뭐가 있어?"
"이 논문의 핵심 아이디어를 초등학생도 이해할 수 있게 설명해줘"
"이 방법을 [내 업무 상황]에 적용하면 어떻게 될까?"
"이 논문의 아이디어 중 실제로 구현하기 어려운 부분이 어디야?"
```

배경 지식을 묻는 질문은 논문을 읽기 전에 던지면 예비 학습 목록을 만들 수 있어 유용하다.

Discussion 탭(v1.5.0+)은 더 깊은 토론에 쓴다. "이 논문 방법론의 가정이 실제로 타당한가?" 같은 비판적 질문을 던지거나, 실험 결과를 다르게 해석할 여지를 찾거나, 내가 정리한 내용에서 틀린 부분을 검토받을 수 있다.

### 관련 논문 찾기

Scholar Deep Search(v1.3.0+)는 라이브러리 폴더를 기반으로 연관 논문을 추천한다. 읽은 논문을 주제별 폴더에 정리하고, Scholar Deep Search에서 폴더를 고르면 추천 목록이 나온다.

Citation 탭(v1.6.0+)은 지금 읽는 논문이 인용한 논문(cited papers)과 이 논문을 인용한 논문(citing papers)을 함께 보여준다. 내 라이브러리에 있는 논문과의 연결도 표시되어, 아이디어가 발전해 온 과정을 추적할 때 쓸 만하다.

### 어노테이션 색상 규칙

하이라이트와 메모는 사이드바에 자동으로 모인다. 색마다 뜻을 정해 두면 리뷰 노트를 만들 때 찾기 쉽다.

| 색 | 용도 |
|---|---|
| 노란색 | 핵심 기여, 꼭 기억할 것 |
| 초록색 | 방법론, 구현 참고사항 |
| 빨간색 | 의문점, 추가 확인 필요 |
| 파란색 | 재미있는 아이디어, 응용 가능성 |

## 내부 구조 추론

사용자 입장을 넘어서, 이런 도구가 내부적으로 어떻게 만들어졌을지 생각해보는 것도 좋은 학습이다.

Moonlight의 개발사는 한국 AI B2B SaaS 회사인 Corca([corca-ai GitHub](https://github.com/corca-ai))다. TypeScript와 Python을 주력으로 쓰고, 이전에 LangChain 기반 에이전트 프레임워크 [EVAL](https://github.com/corca-ai/EVAL)을 오픈소스로 공개했다. 공식 기술 블로그나 아키텍처 문서는 공개되어 있지 않다. 아래는 기능을 보고 추론한 구조이며 실제 구현과 다를 수 있다.

```mermaid
flowchart TB
    A[PDF 페이지] -->|텍스트 선택| B[크롬 확장<br/>감지와 사이드바]
    B -->|요청| C[Corca 백엔드]
    C --> D[논문 PDF 파서]
    D -->|구조화된 결과| E[(논문 캐시)]
    E -->|필요한 섹션| C
    C -->|나눈 프롬프트| F[LLM API]
```

### 크롬 확장

크롬 확장(Manifest V3)이라면 역할은 셋으로 나뉠 것이다. Content Script가 PDF 페이지와 텍스트 선택을 감지해 팝업을 띄우고, 사이드바 UI가 결과를 보여주고, Service Worker가 인증과 백엔드 요청을 맡는다. API 키는 확장 소스코드에 노출되지 않도록 서버에서만 관리할 것이다.

### 논문 전용 PDF 파싱

논문은 다단 레이아웃, 수식, 그림, 표, 인용 번호가 섞여 있어 일반 PDF 파서로는 제대로 처리하기 어렵다. 다음 단계가 필요하다.

1. 레이아웃 분석: 텍스트, 그림, 표, 수식 영역을 나누고 다단의 읽기 순서를 복원한다.
2. 영역별 추출: 텍스트는 섹션 구조로, 수식은 LaTeX로 변환하고, 그림과 표는 캡션과 묶어 VLM으로 처리한다.
3. 참조 연결: `[12]` 같은 번호를 참고문헌과 연결한다.
4. 결과를 구조화된 JSON으로 저장한다.

오픈소스로는 [MinerU](https://github.com/opendatalab/MinerU), [Marker](https://github.com/VikParuchuri/marker), [Layout Parser](https://github.com/Layout-Parser/layout-parser)가 비슷한 문제를 푼다. Moonlight가 이 중 하나를 쓰는지, 자체 파이프라인을 구축했는지는 확인할 수 없다.

### LLM 호출과 검색

요약이나 자동 하이라이트는 파싱 단계에서 얻은 섹션 구조로 프롬프트를 나눠 처리할 가능성이 높다. 논문 전체를 매번 넣으면 비용과 지연시간이 늘기 때문이다.

Scholar Deep Search는 라이브러리의 논문을 벡터 임베딩으로 인덱싱하고 유사도로 관련 논문을 찾는 구조로, 스마트 인용은 Semantic Scholar나 OpenAlex 같은 학술 API에서 메타데이터를 가져오는 구조로 추정한다.

요소 하나하나는 이미 공개된 기술이다. 내가 보기에 Moonlight의 차별점은 논문이라는 도메인에 맞게 조합하고 UX를 다듬은 데 있다.

## 마치며

Moonlight는 논문 읽기의 진입장벽을 크게 낮춰준다. 논문이 익숙하지 않은 내게는 AI가 동료처럼 옆에서 설명해주는 느낌이다. Pro 플랜은 하루에 여러 편의 논문을 훑어봐야 할 때 차이가 크고, 일주일에 두세 편이라면 Free로 시작해도 된다.

## 참고

- [Moonlight 공식 사이트](https://www.themoonlight.io/en)
- [Chrome Web Store](https://chromewebstore.google.com/detail/moonlight-ai-colleague-fo/lhipdkibljepmfojllcfflfflhflcbgi)
- [Moonlight 공식 문서](https://docs.themoonlight.io) (2026년 12월 기준 로그인 필요)
- [Microsoft Edge Addons](https://microsoftedge.microsoft.com/addons/detail/ooehfalieoijnicnkjaghkkhamaalffn)
- [corca-ai GitHub](https://github.com/corca-ai)
- [EVAL - Corca의 LangChain 에이전트 프레임워크](https://github.com/corca-ai/EVAL)
- [MinerU - 학술 논문 PDF 파서 오픈소스](https://github.com/opendatalab/MinerU)
