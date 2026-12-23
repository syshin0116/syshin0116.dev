---
title: "Clidex 검색 개선: 커버리지 43% → 91%, 정확도 47% → 82%"
date: 2026-03-25
modified: 2026-12-23
tags:
  - Projects
  - Rust
  - CLI
  - AI-Agent
  - Search
  - BM25
  - Homebrew
  - Semantic-Search
draft: false
enableToc: true
description: "Clidex의 검색 성능을 외부에서 모은 인기 도구로 다시 진단하고, 데이터 수집과 검색 점수 계산을 고친 과정. 인덱스는 485개에서 5,260개로, 커버리지는 43%에서 91%로 늘었다."
summary: "AI 에이전트용 CLI 도구 검색기 Clidex는 20개 모의 도구 기준으로는 100% recall이었지만, 실제 인기 CLI 도구 88개로 테스트하자 커버리지 43%, 검색 정확도 47%에 그쳤다. 이 글은 문제를 진단하고, 데이터 파이프라인과 검색 알고리즘을 고쳐 커버리지 91%, 정확도 82%로 개선한 과정을 기록한다."
published: 2026-03-25
---

Clidex는 AI 에이전트가 CLI 도구를 찾을 때 쓰는 검색기다. 이전 버전은 직접 만든 20개 모의 도구와 30개 쿼리에서 100% recall을 달성했다. 하지만 LLM이 실제로 필요로 할 도구를 찾아 주는지는 이 테스트로 알 수 없었다. 2024-2026년 인기 CLI 도구 88개를 웹에서 모아 다시 재보니 절반 이상이 인덱스에 없었다.

수집 소스를 넓히고 검색 점수 계산을 고친 결과는 다음과 같다. 가장 큰 효과는 알고리즘보다 커버리지에서 나왔다.

| 지표 | 이전 | 이후 | 변화 |
|---|---:|---:|---:|
| 인덱스 도구 수 | 485 | 5,260 | ×10.8 |
| 커버리지 (인기 도구 88개) | 43% | 91% | +48pp |
| Phase 2A (원래 인덱스에 있던 도구, 30개 쿼리) | 90% | 80% | -10pp |
| Phase 2B (이전에 누락됐던 도구, 30개 쿼리) | 3% | 83% | +80pp |
| 전체 정확도 (60개 쿼리) | 47% | 82% | +35pp |
| GitHub stars를 확보한 도구 | 437 | 3,896 | ×8.9 |

## 진단 1: 인기 도구의 절반이 인덱스에 없었다

테스트는 둘로 나눴다. 커버리지는 88개 도구가 인덱스에 있는지를 보고, 발견성은 도구 이름을 모르는 상태에서 자연어로 찾을 수 있는지를 본다.

```
커버리지:  38/88 = 43%  - 인기 도구의 절반 이상이 인덱스에 없음
Phase 2A:  27/30 = 90%  - 인덱스에 있는 건 잘 찾음
Phase 2B:   1/30 = 3%   - 없는 도구는 당연히 못 찾음
Overall:   28/60 = 47%  - 실질적 검색 정확도
```

인덱스에 있는 도구는 90%를 찾았지만, 없는 도구는 찾을 방법이 없었다. 누락된 도구는 최근 많이 쓰이는 것에 몰려 있었다.

| 카테고리 | 누락 도구 | 영향 |
|---|---|---|
| AI/LLM CLI | aider, claude-code, open-interpreter, aichat, llm, shell_gpt 등 전체 | 높음 |
| 패키지/버전 매니저 | uv(82K★), bun(88K★), mise, volta, fnm | 높음 |
| DevOps | dive(54K★), act(70K★), dagger | 높음 |
| 인기 Rust 도구 | btop(31K★), difftastic(25K★), atuin(29K★), ruff(47K★) | 높음 |
| 터미널 | ghostty(49K★), alacritty(63K★) | 중간 |

도구를 awesome-cli-apps 한 곳에서만 발굴했기 때문이다. 아래 그림에서 Homebrew와 GitHub API는 이미 아는 도구의 정보를 채울 뿐, 새 도구는 거의 추가하지 못했다.

![이전 구조: awesome-cli-apps 단일 소스에 의존](https://i.imgur.com/JJpEpl2.png)

## 진단 2: 카테고리와 수식어가 순위를 흔들었다

인덱스에 있는 도구도 엉뚱한 순위로 나오는 경우가 있었다.

### 카테고리 보너스가 너무 컸다

```
쿼리: "rename files"
기대: nomino, f2 (rename 도구)
실제: trash-cli (삭제 도구) - 1위
```

trash-cli의 카테고리가 "Deleting, Copying, and Renaming"이라 "rename"에 +8점을 받았다. 설명("Move files to the trash")에는 "rename"이 없는데도 카테고리만으로 1위가 됐다.

### 일반적인 수식어가 점수를 지배했다

```
쿼리: "fast python linter"
기대: ruff
실제: starship, fd, yazi - "fast"에만 매칭

쿼리: "node version manager fast"
실제: yazi, gitui, lf - 전부 "fast"에 매칭
```

"fast", "modern", "simple" 같은 수식어가 BM25 점수를 지배하고, "python", "linter", "node" 같은 핵심 키워드가 묻혔다.

### 인기도가 덜 반영됐다

```
쿼리: "fuzzy finder"
기대: fzf (79K★)
실제: fzy (작은 프로젝트) - BM25 점수가 비슷할 때 인기도 차이를 반영 못함
```

## 시맨틱 검색은 Model2Vec, 기본 랭킹은 BM25 유지

알고리즘을 고치기 전에 Rust 검색 라이브러리와 시맨틱 검색 방식을 비교했다. CLI에 함께 배포하므로 바이너리 크기와 오프라인 동작을 가장 중요하게 봤다.

| 크레이트 | 필드 부스트 | 퍼지 | 스테밍 | 바이너리 영향 | 판정 |
|---|---|---|---|---|---|
| tantivy | 네이티브 | 지원 | 지원 | 무거움 (+10MB) | 필요 이상으로 큼 |
| probly-search | 네이티브 | 미지원 | 미지원 | 경량 | 유력 후보 |
| nucleo-matcher | N/A | 6-10x 빠름 | N/A | 경량 | fuzzy 교체용으로 채택 |
| bm25 (현재) | 미지원 | 미지원 | 지원 | 경량 | 유지 |

| 시맨틱 검색 방식 | 바이너리 증가 | 쿼리 속도 | 오프라인 | 판정 |
|---|---|---|---|---|
| API 임베딩 (OpenAI) | 0 | 200-500ms | 불가 | 부적합 |
| Candle/ONNX | +20-30MB | 10-50ms | 가능 | 너무 무거움 |
| Model2Vec | +2-3MB | <1ms | 가능 | 채택 |

Model2Vec은 Sentence Transformer를 정적 임베딩 룩업 테이블로 증류한 것이다. 트랜스포머 추론 없이 토큰마다 벡터를 찾아 평균을 내므로 CLI 도구에 맞는다.

SPLADE 임베딩 위에서 서브밀리초 검색을 달성하는 [SEISMIC (SIGIR '24)](https://arxiv.org/abs/2404.18812)도 검토했지만 쓰지 않았다. SEISMIC은 수백만 문서를 위한 인덱스 구조인데 당시 인덱스는 485개라 brute-force가 더 빠르다. 420MB짜리 BERT 모델이 필요해 CLI에 번들할 수도 없다. Clidex에 부족한 것도 검색 속도보다 관련성과 커버리지였다.

## 데이터 수집: 확실한 non-CLI만 제외한다

처음에는 Homebrew에서 CLI 도구만 골라내려 했다. `is_likely_cli()` 함수를 테스트해보니 서버, 게임, 플러그인까지 통과했다.

```
Homebrew 전체:          8,285개
is_likely_cli 통과:     6,916개 (83%) ← 서버, 게임, 플러그인까지 포함
```

반대로 mise("Polyglot runtime manager")는 "runtime" 키워드 때문에 서버로 오분류됐다. GitHub 토픽으로 거르는 방법도 시도했지만, 인기 CLI 도구의 57%가 cli/command-line 토픽을 갖고 있지 않았다.

```
uv(82K★):    토픽 = packaging, python, resolver      ← "cli" 없음
ruff(47K★):  토픽 = linter, python, pep8             ← "cli" 없음
btop(31K★):  토픽 = (없음)                           ← 아예 없음
```

그래서 확실한 non-CLI만 제외하고 나머지는 전부 포함하기로 했다. 인덱스에 nginx가 있어도 "json processor" 검색에 nginx가 나오진 않는다. 반면 ruff를 제외하면 "python linter"를 찾을 수 없다. 이 검색기에서는 빠뜨리는 쪽(false negative)의 손해가 더 들어가는 쪽(false positive)보다 훨씬 크다.

소스는 도구를 발견하는 소스와 정보를 보강하는 소스로 역할을 나눴다. 새 도구 대부분은 Homebrew formulae(+3,721개)와 Cask(+625개)에서 나온다.

![이후 구조: 6개 소스에서 발견하고 repo URL로 중복 제거한 뒤 정보를 보강](https://i.imgur.com/jCrqCkd.png)

### Homebrew formulae

18개를 하드코딩하던 `add_homebrew_cli_tools()`를 자동 수집 함수 `discover_from_homebrew()`로 바꿨다.

```rust
fn discover_from_homebrew(existing: &mut Vec<Tool>, brew_data: &[BrewFormula],
                          analytics: &HashMap<String, u64>) {
    let hard_exclude = [
        "programming language", "runtime environment",
        "database system", "web server", "proxy server",
        "compiler collection", "protocol buffers",
    ];

    for formula in brew_data {
        if formula.keg_only || formula.name.contains('@') { continue; }
        if hard_exclude.iter().any(|kw| desc.contains(kw)) { continue; }

        // 연 5,000회 이상 설치 OR GitHub 레포 있음
        let installs = analytics.get(&formula.name).copied().unwrap_or(0);
        if installs < 5000 && !has_github_homepage { continue; }

        // 자동 카테고리 분류 후 추가
        let category = auto_categorize(&desc, &name);
        existing.push(tool);
    }
}
```

### Homebrew Cask와 npm

ghostty, alacritty 같은 터미널 에뮬레이터는 formula가 아닌 Cask에만 있다. "terminal", "shell", "emulator" 같은 키워드로 7,575개 cask에서 625개를 골랐다. npm registry에서는 `cli`, `command-line-tool` 키워드로 인기순 검색해 claude-code, bun 등 97개를 추가했다.

### repo URL 기준 중복 제거

6개 소스에서 같은 도구가 다른 이름으로 올 수 있다. git-delta는 awesome-cli-apps에서는 delta, Homebrew와 crates.io에서는 git-delta다. 이름만 비교하면 중복을 알 수 없어서 GitHub repo URL을 dedup key로 썼다.

```rust
fn deduplicate(tools: &mut Vec<Tool>) {
    // Phase 1: 같은 repo URL → 머지 (install 합집합, tags 합집합, 더 긴 설명)
    // Phase 2: 같은 이름 → 더 많은 데이터를 가진 쪽 유지
}
```

## 검색 점수 계산 수정

쿼리에서 수식어를 제거하고 동의어를 더해 BM25로 상위 100개 후보를 뽑은 뒤, 이름과 설명, 카테고리, 인기도 점수를 더해 순위를 다시 매긴다.

![검색 스코어링 파이프라인](https://i.imgur.com/43dg6Sf.png)

### 쿼리에서 수식어 제거

```rust
const QUERY_NOISE: &[&str] = &[
    "fast", "modern", "simple", "easy", "best", "good",
    "tool", "tools", "command", "alternative", "replacement",
    "want", "need", "looking", "for", "something", ...
];

// "fast python linter" → "python linter"
// → ruff가 1위로 올라옴
```

### stars가 없으면 Homebrew 설치 수로 인기도 계산

Homebrew의 install-on-request analytics는 종속성으로 설치된 경우를 빼고 사용자가 직접 설치한 횟수를 제공한다. 33,000개 도구의 연간 설치 수를 얻을 수 있었다.

```
uv:        1,200,336회/년
mise:        591,458
fzf:         505,577
jq:          684,701
lazygit:     234,674
btop:        137,128
ruff:        112,044
atuin:        98,896
```

GitHub stars가 없는 도구에는 이 값을 인기도로 썼다.

```rust
fn popularity_boost(tool: &Tool) -> f64 {
    // 1차: GitHub stars (0-20점)
    if let Some(stars) = tool.stars { return stars_to_boost(stars); }
    // 2차: Homebrew install-on-request (0-18점)
    if let Some(installs) = tool.brew_installs_30d { return installs_to_boost(installs); }
    // 3차: 데이터 없음 → 0.5점 (낮은 기본값)
    0.5
}
```

"fuzzy finder"를 검색하면 이제 fzf(505K installs)가 fzy보다 위에 나온다.

### 카테고리 보너스 조건 강화

```rust
// 이전: 카테고리 매칭 → 무조건 +8점
// 이후: 설명에도 매칭되면 +8점, 카테고리만 매칭되면 +2점
let cat_bonus = if desc_match_count > 0 {
    matching_terms as f64 * 8.0    // 설명도 매칭 → 확신
} else {
    matching_terms as f64 * 2.0    // 카테고리만 매칭 → 약한 신호
};
```

"rename files"에서 trash-cli는 설명에 "rename"이 없어 +2점만 받고, 설명에 "rename"이 있는 nomino가 위로 올라온다.

### nucleo-matcher와 Model2Vec 추가

퍼지 매칭은 `fuzzy-matcher`(skim)에서 Helix editor가 쓰는 `nucleo-matcher`로 바꿨다. 6-10배 빠르고 Unicode 지원이 낫다.

시맨틱 검색은 `--features semantic`으로 켤 때만 동작한다. BM25와 코사인 유사도의 순위를 RRF(Reciprocal Rank Fusion)로 합산한다.

```
[빌드 타임]
tool descriptions → Model2Vec(potion-base-2M, 64dim) → index.embeddings.bin

[쿼리 타임]
query → Model2Vec → 쿼리 벡터
  BM25 랭킹 + 코사인 유사도 랭킹
  → RRF: score(d) = 1/(60+rank_bm25) + 1/(60+rank_semantic)
  → 최종 결과
```

## 빌드 시간: 23분에서 5분으로

도구가 485개에서 5,260개로 늘면서 GitHub API로 stars를 가져오는 단계가 병목이 됐다. 5,000개 레포를 순차 호출하는 데 17분이 걸려 전체 빌드 23분 중 75%를 차지했다. 매일 빌드하면 월 690분이다. 글을 쓴 당시 GitHub Free 플랜의 월 2,000분 한도로 보면 35%에 해당한다. 다만 이 한도는 비공개 저장소에 적용되고, [공개 저장소의 표준 러너 사용은 무료](https://docs.github.com/en/billing/concepts/product-billing/github-actions)다.

![빌드 최적화 전후의 단계별 소요 시간](https://i.imgur.com/6mjyUny.png)

### 이전 인덱스를 stars 캐시로 재사용

JSON이나 SQLite 캐시를 새로 만드는 대신 이전 빌드의 `index.yaml`을 캐시로 썼다. 이미 3,896개 도구의 stars가 들어 있어 관리할 파일이 늘지 않는다.

```yaml
# build-index.yml
- name: Download previous index for stars cache
  run: |
    curl -fsSL -o prev_index.yaml \
      https://github.com/${{ github.repository }}/releases/download/index/index.yaml \
      || echo "No previous index found"

- name: Build index
  run: ./target/release/build_index index.yaml prev_index.yaml
```

```rust
fn load_stars_cache(path: &str) -> HashMap<String, (u64, Option<String>, Option<String>)> {
    let index: Index = serde_yaml::from_str(&std::fs::read_to_string(path)?)?;
    index.tools.into_iter()
        .filter_map(|t| t.stars.map(|s| (t.name.to_lowercase(), (s, t.last_updated, t.links.homepage))))
        .collect()
}
```

3일 이내 캐시는 재사용하고, 새 도구나 3일이 지난 것만 API로 가져온다. 둘째 날부터는 예상치다.

```
Day 1: 768 캐시 + 3,132 fetch (첫 빌드, 캐시 부분 적용)
Day 2: ~3,896 캐시 + ~200 fetch (대부분 캐시 히트)
Day 3+: ~3,800 캐시 + ~300 fetch (3일 순환 갱신)
```

### API 호출 10개 병렬화

```rust
// 10개씩 병렬 fetch
for chunk in to_fetch.chunks(concurrency) {
    let futures: Vec<_> = chunk.iter()
        .map(|(_, owner, repo)| fetch_single_github(owner, repo, token, client))
        .collect();
    let results = futures::future::join_all(futures).await;
    // ...
}
```

| | 이전 | 캐시 + 병렬 |
|---|---|---|
| Stars 수집 | 17분 (5,000 순차) | 1분 40초 (768 캐시 + 3,132 병렬) |
| 전체 빌드 | 23분 33초 | 5분 41초 |
| 월 Actions 사용량 | 690분 | ~170분 |

캐시 히트율이 올라가면 전체 빌드는 ~4분, 월 사용량은 ~120분으로 줄 것으로 예상한다.

## 결과 해석

이전에는 인덱스에 없어 검색할 수 없던 도구를 자연어로 찾을 수 있게 됐다.

```
"fast python linter"        → ruff       (이전: starship)
"python package manager"    → uv         (이전: 검색 불가)
"shell history sync"        → atuin      (이전: 검색 불가)
"docker image explorer"     → dive       (이전: 검색 불가)
"run github actions locally"→ act        (이전: 검색 불가)
"system monitor tui"        → btop       (이전: 검색 불가)
"structural diff"           → difftastic (이전: 검색 불가)
"node version manager"      → fnm        (이전: 검색 불가)
"polyglot version manager"  → mise       (이전: 검색 불가)
"sed replacement"           → sd         (이전: 검색 불가)
```

반면 원래 인덱스에 있던 도구의 정확도(Phase 2A)는 90%에서 80%로 내려갔다. 도구 수가 10배로 늘어 경쟁하는 도구가 많아졌기 때문이다.

| 쿼리 | 기대 | 실제 | 해석 |
|---|---|---|---|
| disk usage analyzer | dust | gdu | 둘 다 disk usage 도구라 오답으로 보기 어려움 |
| process monitor | procs | htop | htop의 설치 수(125K)가 압도적이라 합리적 |
| fuzzy finder | fzf | fzf | stars 반영 후 해결 |
| http api client tui | curlie | ATAC | 둘 다 API client TUI라 오답으로 보기 어려움 |

실패로 집계된 쿼리 대부분은 다른 관련 도구가 나온 경우다. 정답을 도구 하나로 고정한 채점 방식이라 이런 결과도 오답이 된다.

82%라는 정확도에는 한계도 있다. 문제를 찾을 때 쓴 쿼리로 개선 결과도 다시 쟀으므로, 처음 보는 쿼리에서는 더 낮을 수 있다. 다음 글 [[Projects/Clidex/03-Search-Quality-Hardening|검색 품질 강화]]에서 테스트를 보완했다.

## 배운 점

알고리즘보다 커버리지가 먼저였다. 처음에는 BM25 튜닝에 집중했지만, 인덱스에 없는 도구는 어떤 알고리즘으로도 찾을 수 없다. 쿼리 전처리와 popularity boost가 정확도를 80%에서 82% 정도로 올리는 동안, 데이터 소스 확장은 커버리지를 43%에서 91%로 올렸다.

직접 만든 데이터로 한 테스트는 이 문제를 드러내지 못했다. 20개 도구에서 나온 100% recall은 내가 넣은 도구를 내가 만든 쿼리로 찾은 결과였다. 웹에서 모은 88개 도구처럼 밖에서 가져온 목록이 있어야 빠진 것을 알 수 있다.

Homebrew의 직접 설치 횟수는 GitHub stars보다 실제 사용에 가까운 지표다. 다만 macOS와 Homebrew 사용자에 치우친 값이고, npm이나 pip로 주로 설치하는 도구는 낮게 나온다.

## 다음 단계

새로운 CLI 도구가 Homebrew에 등록되면 다음 일일 빌드에서 자동으로 인덱싱된다. 유입 규모는 소스마다 다르다.

| 소스 | 신규 도구 유입 | 자동화 수준 |
|---|---|---|
| Homebrew formulae | 주 20-30개 새 formula | 완전 자동 |
| awesome-cli-apps | 주 5-10개 커뮤니티 PR | 자동 반영 |
| toolleeo/cli-apps | 주간 업데이트 | 자동 반영 |
| Homebrew Cask | 수시 추가 | 완전 자동 |
| npm registry | 수시 추가 | 완전 자동 |

남은 작업은 다음과 같다.

- modern-unix awesome-list 파서 수정: 마크다운 형식이 달라 0개 파싱됨
- Homebrew Cask CLI 필터 정밀화: 625개 중 순수 터미널 앱만 선별
- PyPI console_scripts 자동 발견: shell_gpt 같은 pip 전용 도구 포함
- Model2Vec 시맨틱 검색 CI 통합: 일일 빌드에서 임베딩 자동 생성

GitHub: [syshin0116/clidex](https://github.com/syshin0116/clidex)
