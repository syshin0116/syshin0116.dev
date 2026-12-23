---
title: "Clidex 검색 품질 강화: 오타 교정, 테스트 정교화, 데이터 소스 확장"
date: 2026-04-04
modified: 2026-12-23
tags:
  - Projects
  - Rust
  - CLI
  - AI-Agent
  - Search
  - BM25
  - Testing
draft: false
enableToc: true
description: "Clidex의 오타 교정, 동의어 검색, 짧은 단어 매칭 버그를 고치고, 경쟁 도구 fixture와 실제 인덱스로 테스트를 강화한 과정."
summary: "커버리지 91%, 정확도 82%까지 올린 CLI 도구 검색기 Clidex에서 코드 리뷰로 검색 알고리즘의 구조적 문제 3가지가 드러났고, 20개 도구 fixture(고정 테스트 데이터)에서 100% 통과하던 테스트가 실제 품질을 충분히 검증하지 못한다는 점도 확인됐다. 이 글은 알고리즘 버그 수정, 테스트 강화, 데이터 소스 확장을 기록한다. 모든 수치는 로컬 인덱스(`~/.clidex/index.yaml`, 2026-04-02 빌드, 5,277개 도구) 기준이다."
published: 2026-04-04
---

[[Projects/Clidex/02-Search-Improvement|이전 글]]에서 Clidex의 커버리지를 91%, 정확도를 82%까지 올렸다. 그 뒤 코드 리뷰에서 오타 교정, 동의어 검색, 짧은 단어 매칭이 의도대로 동작하지 않는다는 사실이 드러났다. 기존 테스트는 20개 도구에서 100% 통과하고 있어 이 문제를 하나도 잡지 못했다.

이 글은 세 문제를 고친 방법과, 실제 품질을 확인하도록 테스트를 바꾼 과정을 다룬다. 수치는 모두 로컬 인덱스(`~/.clidex/index.yaml`, 2026-04-02 빌드, 5,277개 도구) 기준이다.

| 문제 | 원인 | 수정 |
|---|---|---|
| `ripgrpe`로 ripgrep을 찾지 못함 | fuzzy 결과에도 substring 포함을 요구 | Levenshtein distance 추가 |
| 동의어로만 찾은 도구가 결과에서 빠짐 | 마지막 gate가 원래 쿼리 단어만 확인 | 확장한 동의어로 재검증 |
| "at"이 "data"에 매칭됨 | 전체 메타데이터를 substring으로 검색 | 단어 경계 기준 매칭 |

## 오타 교정: 문자 순서가 바뀐 오타를 놓쳤다

README에는 "Catches typos"라고 적혀 있지만 `ripgrpe` → `ripgrep` 같은 전형적 오타가 매칭되지 않았다. Fuzzy fallback 경로의 `has_anchor`가 substring 포함을 요구했는데, 오타가 난 문자열은 원래 이름의 substring이 아니므로 항상 탈락했다.

```rust
// 이전: substring 포함이 필수 → 오타는 통과 불가
let has_anchor = name_lower.contains(&query_lower)
    || query_lower.contains(&name_lower);

if best_fuzzy > fuzzy_threshold && has_anchor {
    // ripgrpe → ripgrep: has_anchor = false → 탈락
}
```

이 조건을 없애도 문자 순서가 바뀐 오타(transposition)는 잡히지 않는다. nucleo-matcher는 subsequence matcher라서 검색어의 모든 문자가 대상에 순서대로 있어야 한다. `ripgrpe`(r,i,p,g,r,p,e)를 `ripgrep`(r,i,p,g,r,e,p)에서 찾으면 마지막 `p` 뒤에 `e`가 없어서 매칭에 실패한다.

그래서 Levenshtein distance를 추가했다.

```rust
fn edit_distance(a: &str, b: &str) -> usize {
    // 표준 Levenshtein DP
}

// 단일 단어 쿼리에서만 실행 (multi-word는 도구 이름 오타가 아님)
let is_single_word_query = !query_lower.contains(' ');

// 길이별 허용 거리: 4-5자 → 1, 6자+ → 2
let max_edit = if !is_single_word_query { 0 }
    else if qlen >= 6 { 2 }
    else if qlen >= 4 { 1 }
    else { 0 };

// Early bailout: 길이 차이가 max_edit보다 크면 계산 skip
let is_typo_match = if max_edit > 0 {
    let name_len_diff = qlen.abs_diff(name_lower.len());
    if name_len_diff <= max_edit {
        edit_distance(&query_lower, &name_lower) <= max_edit
    } else { false }
} else { false };
```

5,277개 도구의 이름마다 edit distance를 계산하면 느려지므로 세 조건으로 계산을 줄였다.

1. 여러 단어로 된 쿼리는 건너뛴다. `"csv to json"`은 도구 이름의 오타일 가능성이 낮다.
2. 길이 차이가 `max_edit`보다 크면 O(n*m) 계산을 건너뛴다.
3. 4-5자의 짧은 이름은 edit distance 1만 허용한다.

세 번째 조건 때문에 짧은 이름의 순서 바뀜은 여전히 교정되지 않는다. 표준 Levenshtein은 삽입, 삭제, 치환만 세므로 인접한 두 글자가 바뀌면 거리가 2다. 4-5자 이름까지 교정하려면 인접 문자 교환을 1로 세는 OSA(optimal string alignment)나 Damerau-Levenshtein을 써야 한다. Rust에서는 [strsim](https://docs.rs/strsim/latest/strsim/) 크레이트가 두 방식을 모두 제공한다.

## 동의어: 후보로 찾고도 마지막 gate에서 탈락했다

`expand_query()`는 쿼리를 동의어로 확장해 BM25 후보를 찾는다. "archive tool"을 검색하면 `compress`, `zip`, `tar`, `pack` 같은 단어가 추가된다. 그런데 이후의 confidence gate는 원래 쿼리 단어만 확인했다. 도구 메타데이터에 "archive"가 직접 없으면 `covered == 0`으로 탈락했다.

```rust
// 이전: 원래 query_terms만 체크 → synonym-only 매치 죽음
let (intent_bonus, covered, _) = intent_coverage(&query_terms, tool);
if name_bonus == 0.0 && (lexical_score < 2.0 || covered == 0) {
    continue; // synonym으로 겨우 찾은 결과가 여기서 탈락
}
```

수정한 gate는 원래 단어로 맞는 것이 없을 때 확장한 단어로 한 번 더 확인한다.

```rust
// 수정: covered == 0이면 synonym 확장 term으로 재검증
let (syn_intent_bonus, syn_covered) = if covered == 0 {
    let (sb, sc, _) = intent_coverage(&expanded_term_refs, tool);
    (sb * 0.5, sc)  // synonym은 절반 가중치
} else {
    (0.0, covered)
};

let lexical_score = bm25_score + name_bonus + cat_bonus
    + desc_bonus + intent_bonus + syn_intent_bonus;

if name_bonus == 0.0 && (lexical_score < 2.0 || syn_covered == 0) {
    continue;
}
```

```mermaid
flowchart TB
    Q[쿼리] --> X[동의어 확장]
    X --> B[BM25 후보]
    B --> G{원래 단어가 있음}
    G -->|예| S[점수 그대로]
    G -->|아니요| Y{동의어가 있음}
    Y -->|예| H[intent 점수 절반만 반영]
    Y -->|아니요| D[탈락]
```

동의어로만 찾은 결과는 gate를 통과하되 intent 점수를 절반만 받는다. 원래 단어와 직접 맞는 도구보다 위로 올라오는 일을 줄이기 위해서다. 위 그림은 도구 이름이 맞지 않는 경우의 흐름이고, 이름이 맞은 도구는 gate와 관계없이 통과한다.

## intent coverage: 짧은 단어가 긴 단어 안에서 매칭됐다

`searchable.contains(&tl)`로 전체 메타데이터를 substring 검색하고 있어서 "at"이 "d**at**a"에, "no"가 "tech**no**logy"에 걸렸다. 이렇게 우연히 매칭되면 coverage 점수가 부풀려진다. 단어 경계를 기준으로 비교하도록 바꿨다.

```rust
fn word_boundary_match(text: &str, term: &str) -> bool {
    for word in text.split(|c: char| !c.is_alphanumeric() && c != '-') {
        if word.is_empty() { continue; }
        let w = word.to_lowercase();
        if w == term || w.starts_with(term) || term.starts_with(&w) {
            return true;
        }
    }
    false
}
```

필드마다 매칭 방식도 나눴다.

- name/binary: exact match
- tags: exact 또는 prefix match
- category: word-boundary prefix match
- description: word-boundary match

`desc_bonus`에도 같은 `word_boundary_match`를 적용했다.

## 테스트: 경쟁 도구와 실제 인덱스를 추가했다

기존 테스트는 다음 이유로 위 문제를 잡지 못했다.

| 약점 | 설명 |
|---|---|
| fixture가 너무 작음 | 20개 도구에서 "top 5 포함"은 사실상 "결과에 있기만 하면 통과" |
| 경쟁 없음 | jq/miller/csvkit 외에 비슷한 도구끼리 겹치는 사례 없음 |
| 순위 미측정 | A가 결과에 있는지만 보고 B보다 위인지는 보지 않음 |
| false positive 검증 부족 | 의미 없는 쿼리 3개뿐이고, 그럴듯하지만 틀린 결과는 검증하지 않음 |

### 경쟁 도구 8개와 순위 검증

기존 도구와 비슷한 도구 8개를 추가해 fixture를 28개로 늘리고, 두 도구의 상대 순위를 확인하는 assertion을 만들었다.

```rust
// ag가 ripgrep과 "grep" 쿼리에서 경쟁
make_tool("ag", None, "The Silver Searcher - code searching tool similar to ack", "Search", ...),
// gitui가 lazygit과 "git tui"에서 경쟁
make_tool("gitui", None, "Blazing fast terminal-ui for git", "Git", ...),
// lsd가 eza와 "ls replacement"에서 경쟁
make_tool("lsd", None, "The next gen ls command", "File Management", ...),
// curlie가 httpie와 "http requests"에서 경쟁
make_tool("curlie", None, "Power of curl, ease of use of httpie", "HTTP", ...),
```

```rust
fn assert_ranks_above(results: &[SearchResult], higher: &str, lower: &str, query: &str) {
    // higher가 lower보다 위에 랭크되는지 검증
}

// "faster grep" → ripgrep이 ag보다 위여야 함
assert_ranks_above(&r, "ripgrep", "ag", "faster grep");
// "git terminal ui" → lazygit이 gitui보다 위여야 함
assert_ranks_above(&r, "lazygit", "gitui", "git terminal ui");
```

### 실제 인덱스 테스트

`search_real_index_test.rs`는 5,277개 도구가 든 실제 인덱스에서 검색 결과를 확인한다.

| 테스트 | 검증 내용 |
|---|---|
| `real_exact_name_top1` | jq, ripgrep 등 10개 도구가 정확히 #1 |
| `real_ranking_order` | "json processor" → jq가 top 3 |
| `real_false_positive_control` | garbage query → empty |
| `real_result_relevance` | "csv" 결과가 실제로 데이터 관련 도구 |
| `real_typo_correction` | ripgrpe, lazigit 등 5,277개 중에서도 올바른 도구 |
| `real_synonym_queries` | 관련성 기반 검증 (특정 도구 이름 대신 카테고리 적합성) |
| `real_crowded_category` | git/http 같은 밀집 카테고리에서 유명 도구 포함 여부 |
| `real_score_sanity` | exact match가 #2보다 1.5x 이상 높은 점수 |

### 인덱스 커버리지 테스트

`index_coverage_test.rs`는 데이터 수집이 깨졌는지 확인한다. 반드시 있어야 할 도구 목록을 두고 인덱스에 모두 있는지 직접 검사하므로, 검색 결과로 간접 확인할 때보다 원인을 찾기 쉽다.

```rust
const MUST_HAVE_TOOLS: &[(&str, &[&str])] = &[
    ("Data Processing", &["jq", "yq", "dasel", "miller", "csvkit"]),
    ("Search", &["ripgrep", "fd", "fzf", "ag"]),
    ("Git", &["lazygit", "delta", "git"]),
    ("Python", &["poetry", "ruff", "black", "pgcli"]),
    ("Modern Unix", &["atuin", "ouch", "just", "broot", "yazi", "gping"]),
    // ... 총 67개
];
```

| 검증 | 기준 | 현재 |
|---|---|---|
| Must-have 도구 | 67개 중 known missing 외 전부 존재 | 66/67 (known missing: `dog` 1개) |
| 카테고리 수 | 최소 10개 top-level | 83개 |
| 생태계별 도구 수 | Brew 500+, Cargo 30+, npm 10+ | 4,705 / 95 / 131 |
| 총 도구 수 | 최소 4,000개 (regression guard) | 5,277 |

### 새 테스트에서 드러난 문제

테스트를 강화하자마자 fixture에서는 보이지 않던 문제가 나왔다.

- "make http requests"에서 curlie가 httpie보다 위에 나온다. curlie의 설명에 "curl"과 "httpie"가 모두 들어 있어 BM25 점수가 높다. 정답을 하나로 고정하기 어려운 쿼리라 순서를 강제하지 않고 둘 다 top 3에 있는지 확인하도록 바꿨다.
- "faster grep"을 실제 인덱스에서 검색하면 ripgrep이 top 5 밖으로 밀린다. fixture에서는 1위였지만 실제로는 ag, sift, ugrep, vgrep, ripgrep-all이 모두 "grep"과 강하게 매칭된다. 아직 해결하지 못했다.
- "smart cd command"로는 실제 인덱스에서 zoxide를 찾지 못한다. "smart"는 정보가 거의 없고 "cd"는 두 글자라 신호가 약하다.

fixture 테스트는 알고리즘이 의도대로 동작하는지, 실제 인덱스 테스트는 사용자가 볼 순위가 맞는지 확인한다. 한쪽만으로는 위 문제를 구분할 수 없어서 둘 다 유지한다.

## 데이터 소스: crates.io 발굴과 PyPI 추가

아래 두 소스는 코드에 추가했고 다음 인덱스 빌드부터 반영된다. 이 글의 수치에는 들어 있지 않다.

crates.io는 이미 아는 도구에 `cargo install` 명령을 붙이는 데만 쓰고 있었다. 이제 카테고리별 인기 crate에서 새 도구를 찾는다.

```rust
let categories = [
    "command-line-utilities",
    "command-line-interface",
    "development-tools",
    "filesystem",
];
// 카테고리별 top 25 (다운로드 순), 10,000+ 다운로드 필터
// library-only crate 제외 (description에 "library"만 있고 "tool"/"cli" 없는 경우)
```

PyPI에서는 주요 Python CLI 도구 39개를 seed list로 추가하고 `pipx install` 명령을 자동으로 만든다.

```rust
let seed_tools = [
    ("ruff", "ruff"), ("mypy", "mypy"), ("pytest", "pytest"),
    ("pre-commit", "pre-commit"), ("mkdocs", "mkdocs"),
    ("streamlit", "streamlit"), ("dvc", "dvc"),
    ("bandit", "bandit"), ("pylint", "pylint"),
    // ... 총 39개
];
// PyPI JSON API로 메타데이터 수집
// pipx install 명령 자동 생성
```

## 결과

| 지표 | 이전 | 이번 |
|---|---|---|
| Recall (fixture) | 30/30 (100%) | 34/34 (100%), 경쟁 도구 포함 |
| 오타 교정 | 작동 안 함 | ripgrpe→ripgrep, zoxdie→zoxide, lazigit→lazygit |
| 동의어로만 맞는 도구 | gate에서 탈락 | grep files→ripgrep, navigate quickly→zoxide |
| 실제 인덱스 테스트 | 없음 | 10/10 (5,277개 도구) |
| 커버리지 테스트 | 없음 | 4개, must-have 66/67 |
| 순위 assertion | 0 | 4 |
| Recall 통과 기준 | 85% | 95% |
| 성능 (fixture) | ~3ms/query | ~3.6ms/query (28개 도구) |

실제 인덱스에서는 속도가 문제로 남았다. 5,277개 도구의 이름마다 edit distance를 계산하면 쿼리당 ~880ms가 걸린다. 단일 단어 쿼리에서만 실행하도록 제한해 여러 단어 쿼리의 성능은 정상으로 돌아왔지만, 20개 도구 fixture에서는 이런 차이를 느낄 수 없었다.

## 다음 단계

- 실제 인덱스 성능 최적화: 현재 ~880ms/query (5,277 도구). BM25 엔진 캐싱 또는 incremental index로 개선 가능
- crates.io/PyPI 추가분 확인: 다음 인덱스 빌드 후 실제 커버리지 변화 측정
- "faster grep" 랭킹: popularity boost나 "known alias" 가중치 조정 필요
- Homebrew 설치 수 기준 세분화: 사용자가 적은 CLI 도구도 들어올 수 있게 함

GitHub: [syshin0116/clidex](https://github.com/syshin0116/clidex)
