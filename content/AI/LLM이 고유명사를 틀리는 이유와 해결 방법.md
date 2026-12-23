---
title: LLM이 고유명사를 틀리는 이유와 해결 방법
date: 2025-11-11
tags:
- AI
- llm
- chatbot
- Tokenization
- prompt-engineering
- Healthcare
- nlp
draft: false
enableToc: true
description: 헬스케어 챗봇이 약품명과 병원명을 반복해서 틀린 원인을 토큰화 관점에서 추정하고, 도구 응답의 정답 목록으로 생성 결과를 검증해 고친 과정을 정리한다.
summary: "헬스케어 챗봇에서 특정 약품명과 병원명이 반복해서 잘못 표기됐다. 프롬프트를 줄이거나 약품명 목록을 넣어도 해결되지 않아, 도구 응답에서 정확한 이름을 추출하고 생성된 답변을 검증해 치환하는 Evaluate + Rewrite를 적용했다. 5% 미만이던 오류율은 거의 0%로 줄었다. 2026년 5월에는 구조화된 출력과 constrained decoding 같은 대안을 추가로 정리했다."
published: 2025-11-11
modified: 2026-12-23
---
헬스케어 고객 지원 챗봇을 개발하던 중 특정 약품명과 병원명이 반복해서 틀리는 문제를 발견했다. 프롬프트를 줄이거나 약품명 목록을 넣는 방법으로는 해결되지 않았다. 도구 응답에서 정확한 이름을 미리 뽑아 두고, 생성된 답변과 비교해 틀린 이름을 치환하는 Evaluate + Rewrite로 5% 미만이던 오류율을 거의 0%로 낮췄다.

## 특정 고유명사에 집중된 오류

전체 오류율은 5% 미만이었지만 오류는 약품명, 병원명, 거래처명 일부에 몰려 있었다. 헬스케어에서는 약품명 하나가 틀려도 잘못된 정보가 되므로 비율이 낮다고 넘길 수 없었다.

> [!example] 실제 사례
> 사용자: "토스젯에이에 대해 알려주세요"
>
> 기대 응답: "토스젯에이는..."
> 실제 응답: "토스젯 에이는..." 또는 "토스제트에이는..."

## 원인 추정: 프롬프트 길이보다 토큰 분할

### 짧은 프롬프트에서도 나온 오류

처음에는 약품명과 병원명 목록 등을 프롬프트에 많이 넣은 탓에 LLM이 필요한 정보에 집중하지 못한다고 추측했다. 이를 확인하려고 컨텍스트를 뺀 짧은 프롬프트로 시험했다.

```
System: 당신은 헬스케어 전문가입니다.
User: 토스젯에이에 대해 설명해주세요.
```

짧은 프롬프트에서도 같은 오류가 나왔다. 컨텍스트를 줄이는 것만으로는 해결할 수 없다는 뜻이다.

### 여러 토큰으로 나뉘는 이름

[OpenAI Tokenizer](https://platform.openai.com/tokenizer)에 약품명을 넣어 보니 GPT-4o 기준으로 "Toszet A"는 4개, "토스젯에이"는 6개 토큰으로 나뉘었다.

![OpenAI Tokenizer에서 Toszet A가 4개 토큰으로 나뉜 화면](https://i.imgur.com/carT5fc.png)

![OpenAI Tokenizer에서 토스젯에이가 6개 토큰으로 나뉘고 젯 글자가 두 토큰으로 쪼개진 화면](https://i.imgur.com/SExoS5q.png)

"토스젯에이"는 다섯 글자인데 토큰이 여섯 개다. "젯"이 한 글자로 처리되지 못하고 바이트 단위의 두 토큰으로 쪼개졌기 때문이다. 화면에서 깨진 글자로 보이는 부분이 여기에 해당한다.

LLM은 앞의 토큰을 바탕으로 다음 토큰을 예측한다. 학습 데이터에 드문 이름이 여러 토큰으로 나뉘면 모델은 자주 보지 못한 순서를 매번 정확히 이어야 한다. 그 과정에서 "토스젯 에이"나 "토스제트에이"처럼 비슷하지만 다른 조합이 나온다고 추정했다. 이 실험은 토큰 수와 오류율의 관계를 측정한 것이 아니므로 인과가 증명된 것은 아니다.

## 검토한 방법과 채택하지 않은 이유

| 방법 | 시도 여부 | 판단 |
|---|---|---|
| 프롬프트에 약품명 목록 주입 | 시도 | 목록을 넣어도 오류가 계속됨 |
| Fine-tuning | 검토 | 신제품과 새 병원이 추가될 때마다 다시 학습해야 하고 데이터 확보도 어려움 |
| 토크나이저에 고유명사 추가 | 검토 | OpenAI API에서는 토크나이저를 수정할 수 없고 모델 재학습 비용이 큼 |
| 한글과 영어 이름 병기 | 미시도 | 두 표기가 서로 보완할 것으로 기대했으나 먼저 적용한 방법으로 충분했음 |
| Evaluate + Rewrite | 채택 | 목록만 갱신하면 되고 추가 LLM 호출이 없음 |

프롬프트에는 다음과 같이 목록을 넣었다.

```
System: 당신은 헬스케어 전문가입니다.

다음 약품명을 정확히 사용하세요:
- 토스젯에이
- 베아티정
- 엘리퀴스
...

User: 토스젯에이에 대해 설명해주세요.
```

한영 병기는 다음 형태로 생각했다. Evaluate + Rewrite를 적용하기 어려운 환경이라면 시험해 볼 만하다.

```
System: 다음 약품명을 정확히 사용하세요:
- Toszet A (토스젯에이)
- Product B (프로덕트비)
```

## 채택한 방법: Evaluate + Rewrite

도구 응답은 데이터베이스에서 온 값이라 고유명사가 정확하다. LLM이 답변을 만들기 전에 여기서 이름 목록을 추출해 두면, 생성된 답변을 검증할 기준이 생긴다.

```mermaid
flowchart TB
    A[사용자 질문] --> B[도구 호출]
    B --> C[도구 응답]
    C -->|응답 근거| E[LLM 답변 생성]
    C -->|정확한 이름 추출| D[고유명사 목록]
    E --> F{답변의 이름이 목록과 일치}
    D --> F
    F -->|불일치| H[올바른 이름으로 치환]
    F -->|일치| I[최종 답변]
    H --> I
```

검증과 치환은 문자열 처리로 하므로 LLM을 다시 부르지 않는다. 고유명사 오류율은 거의 0%로 떨어졌고 응답 시간은 거의 늘지 않았다. 새 이름이 생기면 Master Entity List만 갱신하면 된다.

이 방법은 정답 이름을 도구 응답이나 목록에서 얻을 수 있을 때만 쓸 수 있다. 이름이 비슷한 약품이 여러 개라면 잘못된 약품명으로 치환할 위험도 있으므로, 후보가 하나로 정해지지 않을 때는 자동으로 바꾸지 말고 다시 생성하거나 사람이 확인해야 한다.

## 전문가 의견과 비교

해결 방법을 찾는 과정에서 Google의 생성형 AI 부문 Principal Architect인 Catalin Vieru와 인터뷰했다. AWS Principal Cloud Architect(2017-2021)와 Microsoft Azure Cloud Architect(2016-2017)를 거쳐 2024년 5월부터 Google에서 일하고 있다. [인터뷰 전문](https://daglo.ai/share/A8Nd9Z3RSwKNrl58)은 따로 공개했다.

가장 먼저 나온 조언은 에이전트의 역할을 데이터 검색으로 제한하고 최종 답변은 supervisor가 만들게 하라는 것이다. 토큰을 생성하는 곳이 줄어들면 오류가 발생한 지점을 찾기 쉽다.

> [!quote] Catalin Vieru
> "Agent should focus on data retrieval and minimize additional token generation. Let the supervisor handle final response generation to clearly identify error points."

생성 후에는 용어 목록(lexicon)과 답변을 비교하고, 맞지 않으면 2~3회 재시도하라고 했다. Azure의 평가 서비스도 쓸 수 있으며 99% 이상의 정확도가 가능하다고 봤다. 그 밖의 제안은 다음과 같다.

- 정규표현식으로 오류를 빠르게 찾아 교정한다. LLM을 추가로 호출하지 않아도 된다.
- 제품 목록에 맞춰 용어를 고치라는 지시와 함께 supervisor 응답을 LLM에 다시 넣는다.
- 1,000개 샘플로 Fine-tuning하거나, DPO(Direct Preference Optimization)로 특정 용어를 선호하게 학습시킨다.
- 의료 도메인에 특화된 임베딩 모델을 쓴다.
- 복잡한 질의를 단계별로 나누고 중간 결과를 표시해 디버깅을 쉽게 한다.

> "복잡한 시스템을 분할하고 LLM의 자유도를 제한함으로써 예측 가능한 동작을 확보한다"

우리가 채택한 방법은 용어 목록과 생성 결과를 비교한다는 점에서 이 조언과 같다. 불일치할 때 재시도하는 대신 문자열을 바로 치환했고, 평가 서비스 없이 구현했다는 점이 다르다. 전문 용어의 의미가 맥락마다 달라지는 금융, 약품명과 화학물질명이 규제와 연결되는 바이오의약, 판례명을 정확히 인용해야 하는 법률 분야에도 비슷한 문제가 있다고 했다.

## 2026년 5월 업데이트: 생성 단계에서 오류 차단

원래 기록을 정리하고 6개월이 지난 시점에 새 선택지를 조사했다. Evaluate + Rewrite는 여전히 쓸 수 있지만, 생성 단계에서 이름을 제한하면 고칠 오류 자체가 줄어든다. 환각 완화 서베이([arXiv 2510.24476](https://arxiv.org/html/2510.24476v1))도 RAG와 추론 강화에 탐지, 검증, 교정을 여러 층으로 결합하는 체계를 향후 과제로 제시한다.

### Structured Output으로 엔티티 ID 선택

OpenAI, Anthropic, Gemini, Cohere, xAI가 JSON Schema 기반 structured output을 지원한다. LLM에는 이름 대신 엔티티 ID를 출력하게 하고, 서버가 Master Entity List에서 이름을 찾아 넣는다.

```json
{
  "entity_ids": ["TOSJET_A", "HOSPITAL_X"],
  "summary": "환자가 문의한 {ENTITY:TOSJET_A}의 효능은..."
}
```

LLM이 "토스젯에이"라는 문자열을 직접 만들지 않으므로 오타가 생길 자리가 줄어든다. 순서는 다음과 같다.

1. LLM이 허용된 ID 중에서 고른다.
2. 서버가 ID를 이름으로 치환한다.
3. Evaluate 단계에서 ID 없이 본문에 직접 쓴 이름을 찾는다.

스키마가 ID의 형식을 제한해도 올바른 약품을 골랐는지는 보장하지 않는다. ID가 목록에 있는지도 서버에서 확인해야 한다. [Anthropic 문서](https://docs.anthropic.com/en/docs/build-with-claude/structured-outputs)는 거절하거나 `max_tokens`에 걸린 응답은 스키마와 맞지 않을 수 있고, Claude 5.5 이하 모델에서는 enum 값의 대소문자가 달라질 수 있다고 안내한다(2026년 12월 기준).

### Self-hosted 환경의 constrained decoding

모델을 직접 운영하면 Master Entity List를 trie로 만들고, 이름을 생성하는 자리에서 trie에 없는 토큰의 확률을 0으로 만들 수 있다. "토", "스" 다음에 "젯"을 이루는 바이트 토큰만 허용하면 "제트" 같은 변형은 나올 수 없다.

- [XGrammar](https://arxiv.org/pdf/2411.15100): 토큰당 40μs 미만의 오버헤드를 보고했다. [vLLM](https://docs.vllm.ai/en/latest/features/structured_outputs.html)은 xgrammar와 guidance를 지원하고 요청에 따라 자동으로 고른다(2026년 12월 기준).
- [Outlines](https://github.com/dottxt-ai/outlines): FSM 기반이며 multi-turn에서 강하다.
- [LM Format Enforcer](https://github.com/noamgat/lm-format-enforcer): 파서와 prefix tree를 쓴다. RAG 비교 연구([arXiv 2509.06631](https://arxiv.org/html/2509.06631v1))에서 0-turn 환각이 가장 낮았다. 최신 vLLM에서는 백엔드로 지원하지 않는다.
- llguidance: guidance-ai의 구현이다.

제약은 이름을 넣는 자리에만 좁게 거는 편이 안전하다. [arXiv 2604.06066](https://arxiv.org/abs/2604.06066)은 Qwen3-8B 실험에서 출력 구조를 강제해도 자기 교정이 나아지지 않았고, 형식은 맞지만 의미 오류를 놓치는 structure snowballing이 나타났다고 보고했다.

### 고유명사 정확도를 직접 높이지 않는 기법

[CopySpec](https://aclanthology.org/2025.emnlp-main.1337.pdf)은 컨텍스트에 있는 토큰 열을 복사 후보로 제안해 생성 속도를 높이는 speculative decoding 기법이다. 대상 모델이 받아들인 토큰만 남기므로 원래 모델이 틀릴 이름을 바로잡아 주지는 않는다.

토크나이저에 도메인 어휘를 추가하는 방법은 이커머스에서 시험한 결과가 있다. [Vocabulary Customization 논문](https://arxiv.org/html/2509.26124)은 입력 길이를 최대 20% 줄이고 예측 품질을 유지했다고 보고했다. 이 연구는 처리 효율을 다뤘고 고유명사 표기 정확도는 측정하지 않았다. 새 임베딩을 학습시키는 추가 훈련도 필요하다.

### 한국어 인명과 의약품명 연구

한국어 인명 인식에서는 자주 틀리는 유형을 프롬프트에 명시하는 [Error-Driven Prompting](https://www.mdpi.com/2076-3417/15/24/12977)이 제안됐고, 상용 LLM 세 개에서 F1을 6~9점 높였다. 개인정보로서 이름을 찾아내는 연구이므로 생성할 때의 표기 오류에 그대로 적용된다고 볼 수는 없다.

한영 병기의 효과를 직접 다룬 연구는 찾지 못했다. 의약품명을 국제 표준 어휘에 연결하는 [RAG 연구](https://pmc.ncbi.nlm.nih.gov/articles/PMC11570653/)처럼 이름을 표준 ID로 바꾸는 접근은 있다. 엔티티 ID를 쓴다면 한영 병기를 따로 추가할 필요는 크지 않다.

## 환경별 선택

| 환경 | 우선 검토할 조합 |
|---|---|
| OpenAI API (이 글의 환경) | Structured Output의 엔티티 ID, Evaluate + Rewrite |
| Anthropic Claude | Structured Output의 엔티티 ID, Evaluate |
| Self-hosted (vLLM/SGLang) | 엔티티 trie와 constrained decoding, Evaluate |
| 한국어 인명 중심 | 오류 유형을 명시한 프롬프트, 위 방법과 병용 |

비슷한 문제가 있다면 다음 순서로 확인하는 편이 빠르다.

1. 틀리는 고유명사와 오류 형태를 모은다.
2. 짧은 프롬프트로 재현되는지 시험해 컨텍스트 문제와 구분한다.
3. 도구 응답이나 DB에서 정답 목록을 얻을 수 있는지 확인한다.
4. 사후 검증을 먼저 적용하고, 출력 형식을 바꿀 수 있으면 엔티티 ID 방식을 더한다.

한영 병기의 실제 효과, 모델별 토큰 분할과 정확도의 차이, 한국어와 영어 외 언어에서의 결과는 아직 확인하지 못했다.

## 참고자료

- [OpenAI Tokenizer](https://platform.openai.com/tokenizer)
- [Attention Is All You Need (Transformer 논문)](https://arxiv.org/abs/1706.03762)
- [전문가 인터뷰 전문](https://daglo.ai/share/A8Nd9Z3RSwKNrl58)

### 2026년 업데이트

- [Mitigating Hallucination in LLMs — Survey 2025 (arXiv 2510.24476)](https://arxiv.org/html/2510.24476v1)
- [Structure Snowballing — Constrained Decoding 한계 (arXiv 2604.06066)](https://arxiv.org/abs/2604.06066)
- [Guided Decoding in RAG 비교 (arXiv 2509.06631)](https://arxiv.org/html/2509.06631v1)
- [Vocabulary Customization (arXiv 2509.26124)](https://arxiv.org/html/2509.26124)
- [Korean PII Error-Driven Prompting (MDPI 2025)](https://www.mdpi.com/2076-3417/15/24/12977)
- [CopySpec: Accelerating LLMs with Speculative Copy-and-Paste (EMNLP 2025)](https://aclanthology.org/2025.emnlp-main.1337.pdf)
- [Drug Name Mapping with RAG (PMC11570653)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11570653/)
- [LM Format Enforcer](https://github.com/noamgat/lm-format-enforcer)
- [XGrammar](https://arxiv.org/pdf/2411.15100)
- [Outlines](https://github.com/dottxt-ai/outlines)
