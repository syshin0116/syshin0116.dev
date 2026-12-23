---
title: "변화가 너무 빠른 시대의 기술 정보 레이더"
date: 2026-05-18
tags:
  - AI
  - GitHub
  - open-source
  - research
  - News
  - automation
  - knowledge-management
  - workflow
  - Events
  - hackathon
draft: false
enableToc: true
description: 레포, 논문, 뉴스, 블로그, 소셜 신호와 공모전, 해커톤, 설명회 정보를 자동으로 수집하고, 기존 지식의 변화까지 재평가하는 기술 정보 레이더 설계안.
summary: "사람이 모든 레포, 논문, 뉴스, changelog와 이벤트를 직접 따라가기는 어렵다. 이 글은 여러 source의 신호를 별도 intelligence feed로 수집하고, 이전 상태와 비교해 의미 있는 변화와 낡은 정보를 고른 뒤, 필요한 항목만 지식으로 승격하는 구조를 제안한다. SQLite 스키마, 점수 기준, digest 형식, 시작 순서를 포함한다."
published: 2026-05-18
modified: 2026-12-23
---

기술 정보를 따라가려면 새로 나온 것을 찾는 일과 이미 알고 있던 것의 변화를 추적하는 일을 함께 해야 한다. 이 글은 두 일을 맡는 기술 정보 레이더(Technical Intelligence Radar)의 설계안이다. 여러 source의 신호를 SQLite에 시점별로 쌓고, 이전 상태와 비교해 의미 있는 변화만 digest로 전달하고, 검증된 항목만 장기 지식으로 승격한다.

스키마, 점수 가중치, digest 형식은 모두 제안이다. digest 예시의 항목은 형식을 보여주는 용도다.

> 관련 위키 노트: [[tech-intelligence-radar]]

## 기존 지식의 변화를 놓치는 문제

새 레포와 논문은 매일 나오고, GeekNews나 Hacker News에도 새로운 도구와 사례가 쌓인다. 여기에 더해 이미 알고 있던 레포, 모델, 프레임워크, 방법론도 계속 변한다. 북마크나 링크 모음에는 이 변화가 반영되지 않아서, 처음에는 맞았던 판단이 환경이 바뀌며 틀리게 된다.

| 예전에는 맞았던 판단 | 시간이 지나며 생기는 문제 |
|---|---|
| “GPT-3.5가 비용/성능의 좋은 기본값이다” | 더 싸고 강한 모델이 나오면 기본값이 바뀜 |
| “이 agent framework는 아직 실험적이다” | release와 examples가 늘며 production 후보가 될 수 있음 |
| “이 논문은 구현체가 없어 참고용이다” | 몇 주 뒤 오픈소스 구현체가 나오면 spike 후보가 됨 |
| “이 라이브러리는 star가 많다” | 유지보수가 멈추면 adoption risk가 커짐 |
| “이 방법론은 SOTA다” | benchmark가 갱신되면 더 이상 SOTA가 아님 |

따라서 저장한 지식에는 `created_at`뿐 아니라 `last_verified_at`, `valid_until`, `superseded_by`, `confidence` 같은 필드를 두고 주기적으로 다시 검증해야 한다.

---

## 전체 구조

레이더는 신호를 모아 공통 형태로 정규화하고, 이전 상태와 비교한 결과를 digest와 조치 목록으로 만든다. 그림에서 마지막 화살표는 장기 지식도 다시 비교 대상이 된다는 뜻이다.

```mermaid
flowchart TB
  A["신호 수집<br/>레포, 논문, 뉴스, 이벤트"] --> B["정규화와 snapshot 저장"]
  B --> C["이전 상태와 비교"]
  C --> D["Intelligence feed<br/>요약과 추천"]
  D --> E["Action queue<br/>실험, 도입 검토, 참석"]
  E -->|검증된 항목만| F["Knowledge base"]
  F -->|주기적 재검증| C
```

### 정보의 수명에 따른 저장 위치

정보마다 수명이 다르므로 수집한 내용을 바로 지식 위키에 넣지 않는다.

| Layer | 역할 | 수명 | 예시 |
|---|---|---:|---|
| Raw signals | 외부에서 들어온 원본 신호 | 짧음 | HN 글, 새 release, 논문 링크, LinkedIn post, 해커톤 공고 |
| Intelligence feed | 사용자에게 보여줄 요약/추천 | 짧음~중간 | 오늘의 alert, 주간 digest, 이번 주 spike 후보, D-day 이벤트 |
| Action queue | 실제 판단과 실험으로 이어지는 목록 | 중간 | spike, adopt 검토, reference note, 지원/참석 검토 |
| Knowledge base | 검증된 장기 지식 | 김 | pattern, comparison, playbook, ADR, 실험 결과, 반복되는 시장/정책 신호 |

대부분의 신호는 digest에서 소비되고 사라져도 된다. 공모전, 해커톤, 설명회, 웨비나는 마감일과 참여 여부가 중요하므로 feed와 action queue에서 처리하고, 원문 전체를 장기 지식으로 넣지 않는다.

### 지식으로 승격하는 조건

다음 조건 중 하나를 만족하는 항목을 knowledge base 후보로 올린다.

| 승격 조건 | 예시 |
|---|---|
| 반복 등장 | 여러 주 동안 같은 프레임워크가 계속 언급됨 |
| 실험 완료 | spike 결과 실제 장단점이 확인됨 |
| 의사결정 영향 | 도입/보류/대체 결정에 영향을 줌 |
| 비교 가치 | 여러 도구를 비교하는 기준이 됨 |
| 이벤트에서 반복 확인된 신호 | 공모전 주제나 설명회 내용이 반복되는 시장 수요/정책 방향을 보여줌 |
| 기존 지식 갱신 | 예전 판단이 더 이상 맞지 않음 |

지식 위키에는 링크와 함께 현재 판단, 판단 근거, 마지막 검증일, confidence, 다시 볼 시점, 이 판단을 대체할 수 있는 조건을 적는다.

---

## 수집할 source와 정보

GitHub 레포만 보면 실무자의 반응이나 논문, 적용 기회를 놓친다. source마다 수집할 정보와 해석하는 방법도 다르다.

| Source | 수집할 것 | 의미 |
|---|---|---|
| GitHub repo | repo URL, stars, forks, commit, issue/PR, license, topics | 프로젝트의 현재 상태와 도입 가능성 |
| GitHub release/changelog | release/changelog URL, release body, breaking change, migration guide, security fix | 기존 도구의 변화 방향 |
| GitHub Trending | repo URL, language/topic, star delta | 새 후보 발견 |
| arXiv / HF Papers | paper URL, 제목, abstract, authors, topic, implementation link | 새로운 아이디어와 benchmark 흐름 |
| GeekNews / HN / Reddit / Discord | 원문 URL, discussion URL, 댓글 수, upvote, 토론 맥락 | 실무자 관심과 초기 adoption signal |
| Blogs/RSS | post URL, maintainer/company posts | roadmap, 의도, 운영 사례 |
| Events/Opportunities | event URL, deadline, organizer, eligibility, benefit | 마감이 있는 실행 기회와 시장 수요 신호 |
| Threads/LinkedIn/X | post URL, author, 짧은 사용 후기, 논쟁, 확산 | 빠르지만 noise가 큰 신호 |
| 내부 기록 | PR/ADR/spike note/회고 URL, 결론, 후속 액션 | 나 또는 팀의 환경에서 검증된 지식 |

수집 데이터에는 최소한 `title`, `url`, `source`, `first_seen_at`, `last_seen_at`, `raw_excerpt`, `summary`, `why_it_matters`, `next_action`이 있어야 한다. 요약만 남기면 나중에 판단 근거를 확인할 수 없으므로 원문 링크를 항상 함께 저장한다.

### API와 호출 제한

수집 주기는 source의 호출 제한에 맞춘다.

| Source | 수집 경로 | 호출 제한 |
|---|---|---|
| GitHub | [REST API](https://docs.github.com/en/rest), [Releases API](https://docs.github.com/en/rest/releases) | [인증 없이 시간당 60회, 개인 토큰으로 5,000회](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) |
| arXiv | [arXiv API](https://info.arxiv.org/help/api/user-manual.html) | [3초에 1회 이하, 동시 연결 1개](https://info.arxiv.org/help/api/tou.html) |
| Hacker News | [공식 API](https://github.com/HackerNews/API), [Algolia Search API](https://hn.algolia.com/api) | 각 문서 확인 |

GitHub 레포를 매일 확인할 때는 이전 응답의 `etag`를 `if-none-match` 헤더로 보낸다. 바뀐 내용이 없어 `304`가 돌아오면, 인증된 요청은 기본 호출 한도에서 [차감되지 않는다](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api).

---

## SQLite를 고른 이유

수집 결과에서는 현재 값보다 시간에 따른 변화가 중요하다. [SQLite](https://sqlite.org/about.html)는 self-contained, serverless, zero-configuration, transactional SQL database engine이어서, 별도 서버 없이 파일 하나로 시작하면서 SQL query와 transaction을 쓸 수 있다.

| 요구사항 | YAML/Markdown | SQLite |
|---|---|---|
| 사람이 읽기 쉬움 | 좋음 | 보통 |
| 자동 수집 결과를 계속 append | 불편 | 좋음 |
| 이전 snapshot과 비교 | 어렵거나 스크립트 복잡 | SQL로 쉬움 |
| 여러 source dedupe | 수동 관리 필요 | unique key/index 가능 |
| “30일간 star 증가량” 같은 계산 | 별도 파싱 필요 | query로 가능 |
| daily/weekly digest 생성 | 가능하지만 누적될수록 불편 | 좋음 |
| 나중에 dashboard/API로 확장 | 어려움 | 쉬움 |

추적할 source 목록 같은 설정은 사람이 읽고 고치기 쉬운 YAML에 둔다.

```yaml
sources:
  github_repos:
    - openai/codex
    - langchain-ai/langgraph
  topics:
    - agent
    - rag
    - eval
  feeds:
    - https://news.hada.io/rss
```

### 스키마의 분리 기준

같은 대상도 관측값은 매일 바뀌고, 그 값을 해석한 판단은 또 다른 주기로 바뀐다. 예를 들어 LangGraph라는 item은 하나지만 오늘의 star 수와 다음 달 changelog는 서로 다른 기록이고, "우리 프로젝트에 쓸 만하다"는 해석이다. 그래서 테이블을 다음과 같이 나눈다.

- `sources`: 정보의 출처와 수집 주기
- `items`: 레포, 논문, 뉴스 글, 해커톤 같은 추적 대상
- `observations`: star 수, 댓글 수, 최신 release처럼 특정 시점에 관측한 값
- `change_events`: release, 논문 업데이트, 새 공모전 공지 같은 변화 사건
- `assessments`: 유효성, 다음 행동, 지식 승격 여부를 판단한 결과

```sql
-- 어디서 온 정보인가
CREATE TABLE sources (
  id INTEGER PRIMARY KEY,
  type TEXT NOT NULL,              -- github, arxiv, news, blog, social, event, internal
  name TEXT NOT NULL,
  url TEXT,
  fetch_frequency TEXT,            -- daily, weekly, manual
  enabled INTEGER DEFAULT 1
);

-- 추적 대상: repo, paper, article, model, framework 등
CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  source_id INTEGER,
  item_type TEXT NOT NULL,         -- repo, paper, news, blog_post, social_post, event, model
  canonical_id TEXT NOT NULL,      -- owner/repo, arxiv_id, url hash 등
  title TEXT NOT NULL,
  url TEXT,
  first_seen_at TEXT,
  last_seen_at TEXT,
  UNIQUE(item_type, canonical_id)
);

-- 시간에 따라 바뀌는 관측값
CREATE TABLE observations (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL,
  observed_at TEXT NOT NULL,
  metric_name TEXT NOT NULL,       -- stars, latest_release, comments, citations, etc.
  metric_value TEXT,
  raw_json TEXT
);

-- release/changelog처럼 별도 해석이 필요한 변화 이벤트
CREATE TABLE change_events (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL,
  event_type TEXT NOT NULL,        -- release, changelog, paper_update, news_mention, opportunity
  event_at TEXT,
  title TEXT,
  body TEXT,
  summary TEXT,
  has_breaking_change INTEGER DEFAULT 0,
  has_security_fix INTEGER DEFAULT 0,
  has_new_examples INTEGER DEFAULT 0
);

-- 의미 판단과 다음 행동
CREATE TABLE assessments (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL,
  assessed_at TEXT NOT NULL,
  relevance TEXT,                  -- high, medium, low
  confidence TEXT,                 -- high, medium, low
  status TEXT,                     -- watch, rising, stale, superseded, try-soon, adopted, ignored
  next_action TEXT,                -- spike, adopt, reference, monitor, apply, attend, ignore, promote_to_knowledge
  rationale TEXT,
  valid_until TEXT,
  superseded_by TEXT
);
```

이 구조에서는 모델이나 프레임워크의 status를 `adopted`에서 `stale` 또는 `superseded`로 바꾸고 이유를 `rationale`에 남길 수 있다. 앞에서 말한 `last_verified_at`은 item별로 가장 최근의 `assessed_at`에서 구한다. 최근 30일의 star 증가량은 다음 query로 구한다.

```sql
WITH recent AS (
  SELECT item_id,
         CAST(metric_value AS INTEGER) AS stars,
         ROW_NUMBER() OVER (PARTITION BY item_id ORDER BY observed_at) AS from_first,
         ROW_NUMBER() OVER (PARTITION BY item_id ORDER BY observed_at DESC) AS from_last
  FROM observations
  WHERE metric_name = 'stars'
    AND observed_at >= date('now', '-30 days')
)
SELECT i.canonical_id,
       MAX(CASE WHEN from_last = 1 THEN stars END)
         - MAX(CASE WHEN from_first = 1 THEN stars END) AS star_delta
FROM recent AS r
JOIN items AS i ON i.id = r.item_id
GROUP BY i.id
ORDER BY star_delta DESC;
```

이 query는 30일 구간 안의 첫 관측값과 마지막 관측값을 뺀다. 수집을 시작한 지 30일이 안 된 레포는 실제 관측 기간의 증가량만 나온다.

---

## 다시 볼 항목을 고르는 점수 기준

점수는 다시 볼 항목을 고르는 데 쓴다. 가중치는 다음 값에서 시작하고 digest 피드백을 보며 조정한다.

| 기준 | 시작 가중치 | 판단 내용 |
|---|---:|---|
| Relevance | 30% | 내 관심사나 프로젝트와의 연결 |
| Maturity delta | 25% | 문서, 예제, release, benchmark의 개선 |
| Momentum | 15% | star 증가 속도, 언급량 등 관심과 활동의 증가 |
| Trust | 15% | maintainer, 기관, 논문, 라이선스, 실제 사용 사례의 신뢰도 |
| Cost/Risk | 15% | 설치, API, migration 부담 |
| Novelty | 별도 확인 | 단순 반복이 아닌 새로운 변화 |
| Decay risk | 별도 확인 | 기존 지식을 업데이트해야 할 만큼 큰 변화 |
| Actionability | 별도 확인 | spike, adopt, reference, apply, attend로 이어질 가능성 |

새 레포는 Momentum을, 이미 추적하던 레포는 changelog와 Maturity delta를 더 크게 반영한다. star가 급증했다는 이유만으로 spike 대상으로 올리지 않고, changelog에 예제, migration guide, 보안 수정이나 breaking change가 있는지 함께 본다. Decay risk는 새 후보를 찾는 다른 기준과 달리 기존 지식의 재검증 대상을 고르는 기준이다.

---

## 판단에 필요한 정보만 담는 digest

매일 긴 리포트를 보내면 읽지 않게 된다. 급한 변화와 마감이 가까운 일정은 daily alert로 짧게 알리고, 나머지는 weekly digest에서 결정한다. 사람이 고른 조치는 다시 저장해 다음 주 점수에 반영한다.

```mermaid
flowchart TB
  A["감지한 변화"] --> B{"긴급한 변화나<br/>임박한 마감"}
  B -->|있음| C["Daily alert"]
  B -->|없음| D["Weekly digest"]
  C --> E["사람이 조치 선택"]
  D --> E
  E --> F["상태와 다음 행동 저장"]
  F -->|다음 점수에 반영| A
```

### Daily alert

보안 수정과 breaking change를 맨 위에 두고, 의미 있는 변화와 마감이 가까운 일정은 짧게 덧붙인다.

```markdown
# Daily Technical Radar

## 긴급 확인
- Framework A: security fix release
- Model B: pricing/API 정책 변경

## 의미 있는 변화
- Paper X: 공식 구현체 공개됨 → spike 후보
- Repo Y: examples와 migration guide 추가 → adoption risk 감소
- Tool Z: 90일째 release 없음 → stale 후보

## 기회/일정
- AI agent 해커톤: 접수 마감 D-5 → 지원 여부 판단
- 공공데이터 활용 공모전 설명회: 내일 진행 → 참석/녹화 확인
- LangChain webinar: Deep Agents 업데이트 설명 예정 → 참고 후보
```

### Weekly digest

기존 추적 대상의 변화, 새 후보, 이번 주에 할 일 1~3개를 보여준다.

```markdown
# Weekly Technical Intelligence

## 1. 이번 주 새로 볼 것
- 논문 A: benchmark 방향이 바뀔 가능성
- 레포 B: GitHub Trending + HN 토론 동시 발생

## 2. 기존 지식 업데이트 후보
- GPT-3.5 관련 기존 메모: baseline 설명 업데이트 필요
- Tool C: 예전에는 실험적이었지만 v1.0 release로 재평가 필요

## 3. 이번 주 액션
- [ ] Paper A 구현체 확인
- [ ] Repo B 1시간 spike
- [ ] Tool C 기존 wiki note 업데이트 여부 판단
- [ ] 해커톤/공모전 D-day 항목 중 지원할 것과 무시할 것 결정
```

### 근거와 피드백

항목마다 원문 링크, 중요하다고 본 이유, 추천 조치를 함께 적는다. 중요도가 낮은 항목도 아래에 남겨야 사용자가 분류를 고쳐줄 수 있다.

```markdown
## 중요하게 볼 것
1. owner/repo — release에 migration guide와 breaking change가 같이 포함됨
   - 링크: https://github.com/owner/repo/releases/tag/v1.0.0
   - 왜 중요함: 기존 사용자는 업그레이드 리스크가 있고, 새 사용자는 API 안정화 신호로 볼 수 있음
   - 추천: 1시간 spike

## 나머지 수집 항목
- Paper A — 새 benchmark 제안. 구현체는 아직 없음. 링크: ...
- Blog B — maintainer roadmap 언급. 당장 액션은 없음. 링크: ...
- Event C — 접수 마감 D-14. 관심 낮음. 링크: ...
```

"이건 중요하지 않다", "이 source는 계속 봐야 한다", "이런 건 spike 후보로 올려달라" 같은 피드백은 다음 digest의 점수와 source 우선순위에 반영한다.

---

## 시작 순서

처음부터 4주짜리 프로젝트로 크게 설계하면 오히려 손이 안 간다. 작게 수집해 직접 읽어보고, 피드백으로 필터를 고치는 방식이 낫다.

### 1. 링크 inbox 만들기

GitHub repo, release, changelog, paper, blog, HN/GeekNews 글, 이벤트 페이지 URL을 모두 같은 inbox에 넣고 저장한 이유를 한 줄로 적는다. 처음에는 좋은 정보만 고르려고 하지 않는다. 버린 항목이 있어야 필터 기준을 고칠 수 있다.

```yaml
- title: "owner/repo v1.0 release"
  url: "https://github.com/owner/repo/releases/tag/v1.0.0"
  source: github_release
  note: "migration guide가 생겨서 adoption risk 재평가 필요"
  first_seen_at: 2026-05-18
```

### 2. 하루에 한 번 중요한 항목 고르기

수집한 링크를 전부 읽으려 하지 말고, 앞의 digest 형식에 맞춰 중요한 항목과 나머지를 나눈다. 이 단계의 피드백으로 source의 신뢰도, 낮출 키워드, spike 후보의 기준을 정한다.

### 3. 링크가 쌓이면 SQLite로 옮기기

링크가 20~30개를 넘어가면 Markdown/YAML만으로는 이전 상태와 비교하기 어려워진다. 이때 inbox에서 반복되는 필드를 확인해 앞의 테이블로 옮긴다.

### 4. Digest를 action queue와 연결하기

중요 항목마다 다음 중 하나의 조치를 정한다.

- `spike`: 직접 1~3시간 써본다.
- `adopt`: 도입 계획이나 ADR로 넘긴다.
- `reference`: 구조나 아이디어만 저장한다.
- `monitor`: 다음 release나 논문 구현체를 기다린다.
- `apply/attend`: 공모전, 해커톤, 설명회처럼 일정이 있는 항목을 처리한다.
- `ignore`: 왜 버리는지 짧게 남긴다.
- `promote_to_knowledge`: 반복적으로 중요해진 항목만 위키로 승격한다.

첫 버전에서는 링크와 근거를 잃지 않고, 중요한 항목과 나머지를 구분하고, 사용자의 피드백을 다음 digest에 반영하는 데까지만 만든다.
