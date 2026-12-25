---
title: "Clidex: AI 에이전트를 위한 CLI 도구 검색 시스템"
date: 2026-03-14
modified: 2026-12-25
tags:
  - Projects
  - Rust
  - CLI
  - AI-Agent
  - Search
  - BM25
draft: false
enableToc: true
description: AI 에이전트가 CLI 도구를 찾고, 비교하고, 설치할 수 있게 만든 검색기 Clidex의 첫 버전 기록. 임베딩 대신 BM25를 고른 이유와 데이터 수집, 랭킹 구현을 다룬다.
summary: "AI 에이전트가 CSV를 JSON으로 변환하는 도구처럼 필요한 CLI 도구를 찾고 바로 설치할 수 있도록, 도구 메타데이터를 YAML/JSON으로 반환하는 검색기를 Rust로 만들었다. 임베딩 모델과 BM25를 비교해 배포 크기가 작은 BM25에 시노님 확장과 카테고리 부스트를 더하는 방식을 골랐다. 440개 도구 인덱스에서 실사용 쿼리 21개를 모두 통과했지만, 이후 외부 도구 목록으로 다시 재면서 커버리지 문제가 드러났다."
---
![Clidex Logo](https://raw.githubusercontent.com/syshin0116/clidex/main/assets/logo.gif)

Clidex는 LLM과 AI 에이전트를 위한 CLI 도구 검색기다. 어떤 도구가 있고 어떻게 설치하는지를 YAML/JSON으로 반환해서, 에이전트가 웹 검색 없이 도구를 찾아 바로 설치할 수 있다. 검색은 임베딩 모델 대신 BM25에 시노님 확장과 카테고리 부스트를 더해 구현했다. 440개 도구에는 이 방식으로 충분했고, 바이너리를 ~2MB로 유지할 수 있었다.

이 글은 2026년 3월에 만든 첫 버전(v0.2.0)의 기록이다. 수치와 명령어 출력은 모두 그때 기준이며, 이후 바뀐 내용은 [끝부분](#이후-바뀐-점)에 정리했다.

## 에이전트에게 도구 검색기가 필요한 이유

Claude Code로 코딩하다 보면 에이전트가 `grep`이나 `find` 같은 기본 명령어는 자연스럽게 쓰지만, `grep` 대신 `ripgrep`을, `find` 대신 `fd`를, `cat` 대신 `bat`을 쓸 수 있다는 점은 잘 떠올리지 못한다. 에이전트가 이런 대안을 알면 작업 효율이 올라간다.

에이전트도 웹 검색으로 답을 찾을 수는 있다. 하지만 "best CLI tool for CSV to JSON"을 검색하면 다음 비용이 따른다.

| | 웹 검색 | 로컬 CLI 검색 |
|---|---|---|
| 속도 | API 호출, 페이지 파싱, 정보 추출의 왕복 필요 | 로컬 인덱스에서 바로 응답 |
| 비용 | 검색 API 토큰이나 크레딧 소모 | 쿼리당 비용 없음 |
| 재현성 | SEO, 광고, 시점에 따라 결과가 달라짐 | 인덱스가 같으면 결과도 같음 |
| 결과 형태 | 블로그 글이나 Reddit 댓글에서 설치 명령어 추출 | 항상 같은 스키마 |

로컬 검색은 오프라인에서도 동작한다. 대신 인덱스에 없는 도구는 찾을 수 없고, 인덱스를 갱신하지 않으면 정보가 낡는다.

### 기존 카탈로그와의 차이

[cli-anything](https://github.com/chenfan0/cli-anything)이나 awesome-cli-apps 같은 기존 카탈로그는 사람이 훑어보는 것을 전제로 만들어져 있다. LLM도 마크다운을 읽을 수는 있지만, 설치 명령어, stars, 문서 링크가 파싱 가능한 형태로 제공되지 않으면 도구를 골라 설치하는 과정을 자동화하기 어렵다.

| | cli-anything / awesome-cli-apps | Clidex |
|--|------|------|
| 타겟 사용자 | 사람 | AI 에이전트 (+ 사람) |
| 출력 형태 | TUI / 마크다운 | YAML / JSON / Pretty |
| 설치 정보 | 링크만 | `brew install jq` 명령어 직접 제공 |
| 문서 접근 | 사람이 클릭 | `llms.txt` 링크로 에이전트가 직접 읽기 |
| 파이프라인 | 불가능 | `clidex ... \| agent_tool` (기본 YAML) |
| 비교 기능 | 없음 | `clidex compare jq dasel yq` |

[llms.txt](https://llmstxt.org/)는 LLM이 프로젝트를 이해하도록 마크다운 문서를 제공하자는 제안이다. Clidex는 도구의 llms.txt URL도 인덱싱하므로, 에이전트가 도구를 찾은 뒤 사용법 문서까지 이어서 읽을 수 있다. 다만 이 버전에서 llms.txt가 확인된 도구는 1개뿐이었다.

에이전트는 `clidex "csv to json"`을 실행해 결과를 받고, `install` 필드의 명령어로 도구를 설치한다.

![clidex로 도구를 검색하고 설치 명령어를 확인하는 터미널 데모](https://raw.githubusercontent.com/syshin0116/clidex/main/assets/demo.gif)

### 설계 원칙

- 기본 출력은 기계가 읽기 쉬운 YAML로 하고 JSON도 지원한다. `clidex "jq" | 다른_도구`처럼 이어 쓸 수 있다.
- 콘텐츠를 호스팅하지 않고 repo, docs, llms.txt 링크만 제공한다.
- 무작정 크롤링하지 않고 검증된 소스에서 수집한다.

## 데이터 수집

### 소스 선택

| 소스 | 장점 | 단점 | 채택 |
|------|------|------|------|
| [awesome-cli-apps](https://github.com/agarrharr/awesome-cli-apps) | 사람이 큐레이션, 카테고리 분류 완비 | ~426개 한정, 일부 인기 도구 누락 | O (1차 소스) |
| Homebrew formula.json | 8,200+ formulae, 벌크 API | CLI/lib 구분 필요 | O (보강 소스) |
| GitHub API | stars, last_updated | rate limit 60/hr (토큰 없이) | O (메타데이터) |
| crates.io | Rust CLI 생태계 | repo URL 매칭 필요 | O (install 보강) |
| npm | Node CLI 생태계 | bin 필드 확인 필요 | O (install 보강) |
| Repology | 크로스 패키지매니저 | API가 불안정 | X |

awesome-cli-apps를 기본으로 하고 Homebrew로 빠진 인기 도구를 보강했다. awesome-cli-apps에서 427개를 파싱하고, Homebrew에서 tmux, hyperfine, htop 등 15개 인기 도구를 추가로 가져와 총 440개 도구를 인덱싱했다.

설치 명령어는 소스 3개에서 수집했다.

| 소스 | 방법 | 추가된 명령어 |
|---|---|---|
| Homebrew | 이름 매칭으로 `brew install` 추가 | 186개 |
| crates.io | GitHub repo URL 비교 + 알려진 27개 Rust CLI 매핑으로 `cargo install` 추가 | 42개 |
| npm | 알려진 Node CLI 패키지의 `bin` 필드를 확인해 `npm install -g` 추가 | 12개 |

```yaml
# ripgrep 예시 - 2가지 설치 방법 제공
install:
  brew: brew install ripgrep
  cargo: cargo install ripgrep
```

### Homebrew에서 CLI 도구만 골라내기

Homebrew에는 CLI 도구와 라이브러리가 섞여 있어, 전체 8,278개 formula 중 CLI 도구만 걸러내는 휴리스틱을 만들었다.

```rust
fn is_likely_cli(formula: &BrewFormula) -> bool {
    // 1. keg_only면 보통 라이브러리
    if formula.keg_only { return false; }

    // 2. 설명에 라이브러리 키워드 → 제외
    //    "library", "bindings", "header files" 등

    // 3. CLI 키워드 → 포함
    //    "command-line", "terminal", "tui" 등

    // 4. 동작 동사 → 포함
    //    "manage", "monitor", "search", "convert" 등

    // 5. 기본값: 포함 (Homebrew는 CLI 비중이 높음)
    true
}
```

6,909개(83%)를 CLI로 분류했다. 이미 아는 패키지로 확인한 결과는 다음과 같다.

| 케이스 | 정확도 |
|--------|--------|
| 알려진 CLI 도구 10개 (jq, ripgrep, fzf 등) | 9/10 (curl만 미스) |
| 알려진 라이브러리 6개 (openssl, boost 등) | 3/6 |

라이브러리의 절반을 걸러내지 못했다. 이 버전에서는 수동 리스트(`wanted`)에 있는 도구만 추가해서 실제 인덱스에는 영향이 없었다. 다른 패키지가 얼마나 의존하는지를 나타내는 역방향 의존성 수를 쓰면 정확도를 높일 수 있을 것으로 봤다. 의존하는 패키지가 많으면 라이브러리, 적으면 최종 사용자 도구일 확률이 높다.

## 임베딩 대신 BM25를 고른 이유

가장 많이 고민한 부분은 검색이었다. 처음에는 의미 검색(semantic search)을 생각했다. "CSV를 JSON으로 바꾸는 도구"라는 쿼리와 "tabular data processor"라는 설명은 겹치는 단어가 없어도 뜻이 가깝기 때문이다. 조사한 모델은 다음과 같다.

| 모델 | 크기 | 특징 |
|------|------|------|
| Model2Vec (distilled) | ~30MB | 영어 전용, 빠름 |
| MiniLM-L6 (ONNX) | ~25MB | 다국어 가능 |
| all-MiniLM-L6-v2 | ~80MB | sentence-transformers 기반 |

도입하지 않은 이유는 배포 크기와 기대 효과다. Clidex 바이너리는 ~2MB인데 임베딩 모델을 넣으면 30~80MB가 된다. 440개 문서에서는 BM25에 좋은 태그와 시노님 확장을 더해 이미 93%+ recall이 나왔고, 2~5% 개선을 위해 30MB를 더할 이유가 없다고 판단했다.

대신 BM25에 넣는 데이터를 다듬는 데 집중했다. BM25는 단어 빈도와 희소성으로 문서를 평가하면서 문서 길이 정규화와 용어 빈도 포화(saturation)를 적용하는 텍스트 검색 알고리즘이다. 단어가 겹쳐야 찾을 수 있으므로 태그, 별칭, 시노님으로 겹치는 단어를 늘렸다.

이 판단은 인덱스 크기에 달려 있다. 도구가 수천 개로 늘어난 뒤에는 더 작은 Model2Vec 모델을 선택 기능으로 추가했다([[Projects/Clidex/02-Search-Improvement|다음 글]]). 기본 랭킹은 계속 BM25다.

## 검색 구현

인덱스를 빌드할 때 태그를 만들고, 검색할 때 쿼리를 확장해 BM25로 후보를 뽑은 뒤 순위를 다시 매긴다.

```mermaid
flowchart TB
    Q[쿼리: csv to json] --> E[시노님 확장<br/>원래 단어는 2배 가중]
    E --> B[BM25로 상위 50개 후보]
    B --> R[이름, 카테고리, 인기도로<br/>점수 보정]
    R --> T[상위 N개 반환]
```

### 빌드할 때 태그 생성

각 도구의 카테고리 단어, 설명 키워드(둘 다 stopword 제외), 알려진 alias(ripgrep→rg, bat→batcat 등 24쌍)로 검색용 태그를 만든다.

```
도구: ripgrep
설명: "A line-oriented search tool that recursively searches..."
카테고리: Files and Directories > Search
→ 태그: [files, directories, search, line-oriented, tool, recursively,
         ripgrep, rg]  ← 알려진 alias 자동 추가
```

BM25 crate가 필드별 가중치를 지원하지 않아서, 중요한 필드의 텍스트를 반복해 가중치를 흉내 냈다.

```rust
fn build_search_text(tool: &Tool) -> String {
    // 이름 3x - 가장 중요
    // 카테고리 + 태그 2x
    // 설명 1x
}
```

### 시노님 확장

CLI 도메인에 맞는 시노님 ~50개 엔트리를 수동으로 관리한다.

```rust
("grep", &["search", "find", "ripgrep", "rg"]),
("benchmark", &["bench", "performance", "speed", "measure", "hyperfine"]),
("container", &["docker", "podman", "kubernetes", "k8s"]),
("disk", &["storage", "space", "du", "usage"]),
```

"csv to json"은 다음과 같이 확장된다.

```
csv csv to to json json comma-separated tabular spreadsheet tsv jq structured-data
```

시노님은 recall을 올리지만 precision을 떨어뜨릴 수 있다. 초기에 `"benchmark" → "time"`을 넣었더니 "benchmark" 검색에서 시간 추적(time tracking) 도구가 상위에 올라왔다. `"diff" → "compare"`는 "compare movies"라는 설명을 가진 `movie` 도구를 git diff 검색에 끌어올렸다. 그래서 도메인 밖에서도 흔히 쓰는 단어는 시노님에서 뺐다.

### 점수 보정

| 조건 | 점수 |
|---|---|
| 이름 정확 매치 | +50점 |
| 바이너리 이름 매치 | +45점 |
| 태그 exact match | +20점 |
| 카테고리 매치 | +8점 × 매칭 단어 수 |
| 인기도 | stars 기반 0~10점 |

카테고리 매치는 "file manager" 쿼리에서 `Files and Directories > File Managers` 카테고리의 도구를 위로 올린다. 한쪽이 다른 쪽으로 시작하면 같은 단어로 보므로 "manager"와 "managers"도 매칭된다.

```rust
cat_words.iter().any(|cw| cw.starts_with(term) || term.starts_with(cw))
```

`rg`, `fd` 같은 짧은 쿼리는 BM25에서 잘 잡히지 않아 태그 exact match로 보완한다. 또 3글자 이하 쿼리는 fuzzy match threshold를 50에서 80으로 올려 무관한 이름에 걸리는 일을 줄였다.

## 테스트 결과

### 모의 도구 20개

모의 도구 20개에 easy/medium/hard로 나눈 쿼리 30개를 실행했고 모두 통과했다. 기대한 도구가 지정한 순위 안에 있으면 통과다.

| 난이도 | 예시 쿼리 | 통과 기준 |
|--------|-----------|-----------|
| Easy | `jq` | jq (top 1) |
| Easy | `dns lookup` | dog (top 3) |
| Medium | `csv data processing` | miller or csvkit (top 5) |
| Medium | `better ls command` | eza (top 5) |
| Hard | `what is eating my disk space` | ncdu or dust (top 5) |
| Hard | `cat replacement with colors` | bat (top 5) |

속도는 2.6ms/query였다(20개 도구 기준, 목표 50ms 이하).

### 실제 인덱스 440개

실제 인덱스에서 실사용 쿼리 21개를 실행했고 모두 통과로 기록했다. `htop`과 `password manager`는 두 번씩 들어가 서로 다른 쿼리는 19개다.

| 쿼리 | 상위 결과 (최대 5개) |
|------|------------|
| `rg` | ripgrep |
| `htop` | htop, HTTP Prompt |
| `csv to json` | q, strip-json-comments-cli, jp, gron, fx |
| `git diff` | git-delta, git-extras, git commander... |
| `file manager` | far2l, Vifm, clifm, yazi, lf |
| `terminal multiplexer` | tmux, zellij, tmate, warp, gotty |
| `benchmark` | hyperfine, speed-test, speedtest-net |
| `http client` | curlie, xh, ain, ATAC, HTTP Prompt |
| `shell prompt` | starship, intelli-shell, nushell, fish |
| `password manager` | pass, gopass |
| `docker` | docker-pushrm, lazydocker, dockly, lstags, ctop |
| `kubernetes` | k9s |
| `better ls` | eza, lsd, np, duf, ll |
| `download video` | youtube-dl, streamlink, mpv |
| `disk space` | diskonaut, dust, dua-cli, NCDu, duf |
| `json processor` | jq, jc, dasel, GROQ, yq |
| `fuzzy finder` | fjira, fzf, television, happyfinder |
| `bat` | bat, bats-core |
| `fd` | fd |

첫 구현에서 잘못 나오던 쿼리는 다음과 같이 고쳤다.

| 쿼리 | 개선 전 | 개선 후 | 원인 |
|------|---------|---------|------|
| `rg` | (0 결과) | ripgrep | alias 태그 추가 |
| `git diff` | movie (false positive) | git-delta | "diff→compare" 시노님 제거 |
| `benchmark` | dev-time (time tracking) | hyperfine | "benchmark→time" 시노님 제거 + Homebrew 보강 |
| `file manager` | beets (music library) | far2l, Vifm, clifm | 카테고리 부스트 + BM25 후보 풀 확대 |
| `terminal multiplexer` | cmus (music player) | tmux, zellij | "terminal→console" 시노님 제거 + Homebrew 보강 |
| `htop` | HTTP Prompt | htop | Homebrew에서 htop 추가 |

두 테스트 모두 내가 고른 도구와 쿼리로 했다는 한계가 있다. 이후 웹에서 모은 인기 도구 88개로 다시 재니 인덱스에 있는 도구는 43%뿐이었고, 검색 정확도는 47%였다. 진단과 개선 과정은 [[Projects/Clidex/02-Search-Improvement|검색 개선]]에 있다.

## 설치와 명령어

```bash
curl -fsSL https://raw.githubusercontent.com/syshin0116/clidex/main/install.sh | sh
clidex update    # ~/.clidex/index.yaml 다운로드
```

설치 스크립트는 플랫폼(linux/mac, x86/arm)을 감지해 맞는 바이너리를 `~/.local/bin`에 설치한다.

| 명령어 | 동작 |
|---|---|
| `clidex "csv to json"` | 자연어로 검색. `-n 3`으로 결과 수 제한 (기본 10) |
| `clidex info jq` | 도구 하나의 전체 메타데이터 |
| `clidex compare jq dasel yq` | 여러 도구를 나란히 비교. 없는 도구는 경고 후 제외 |
| `clidex trending --category git` | GitHub stars 순 인기 도구 |
| `clidex --categories` | 카테고리 목록과 도구 수 |
| `clidex --category docker` | 카테고리 이름의 부분 문자열로 필터링, stars 순 정렬 |
| `clidex update` | GitHub Release에서 최신 인덱스 다운로드 |
| `clidex stats` | 로컬 인덱스 통계 |

이 버전의 기본 출력은 YAML이고 `--pretty`는 사람이 읽기 좋은 형태, `--json`은 JSON으로 출력한다. 에이전트는 다음 결과에서 `install.brew` 값을 꺼내 실행하면 된다.

```yaml
- name: jq
  desc: JSON processor
  category: Data Manipulation > Processors
  tags: [data, manipulation, processors, json, jq]
  install:
    brew: brew install jq
  links:
    repo: https://github.com/stedolan/jq
    homepage: https://jqlang.github.io/jq/
```

`compare --pretty`는 표로 보여준다.

```
                jq                              dasel                           yq
                ──────────────────────────────  ──────────────────────────────  ──────────────────────────────
Description     JSON processor                  JSON/YAML/TOML/XML processor …  YAML processor
Category        Processors                      Processors                      Processors
Stars           ★ 33.8k                         ★ 7.9k                          ★ 2.9k
Install         brew install jq                 brew install dasel              brew install yq
Updated         2026-03-11                      2026-03-10                      2026-01-02
Repo            https://github.com/stedolan/jq  https://github.com/tomwright/…  https://github.com/kislyuk/yq
```

이 버전의 인덱스 통계는 다음과 같다.

```bash
clidex stats
# Index version: 1
# Generated:     2026-03-14T08:58:23Z
# Total tools:   440
# Categories:    76
# With install:  228
# With stars:    395
# With docs:     0
# With llms.txt: 1
```

## 기술 스택과 인덱스 배포

| 레이어 | 기술 | 이유 |
|--------|------|------|
| 언어 | Rust | 빠른 바이너리, 크로스 컴파일 용이 |
| 검색 | [bm25](https://crates.io/crates/bm25) crate | 순수 Rust, 외부 의존성 없음 |
| Fuzzy matching | [fuzzy-matcher](https://crates.io/crates/fuzzy-matcher) (skim) | 오타 허용, 이름 검색 |
| CLI | [clap](https://crates.io/crates/clap) derive | 선언적 CLI 구조 |
| 직렬화 | serde + serde_yaml + serde_json | YAML/JSON 듀얼 출력 |
| HTTP | reqwest (rustls) | OpenSSL 의존성 제거 |
| 빌드 크기 | opt-level z + LTO + strip | ~2MB 바이너리 |

GitHub Actions 워크플로는 3개다.

| Workflow | 트리거 | 역할 |
|----------|--------|------|
| `ci.yml` | push/PR to main | cargo check + test + clippy + fmt |
| `release.yml` | `v*` 태그 | 5 플랫폼 크로스 컴파일 → GitHub Release |
| `build-index.yml` | 매주 월요일 | 인덱스 자동 빌드 → Release 업로드 |

도구 목록은 바이너리와 따로 배포한다. `build-index.yml`이 만든 `index.yaml`을 GitHub Release에 올리면 사용자는 `clidex update`로 받는다. 바이너리를 다시 설치하지 않아도 새 도구를 검색할 수 있다. 인덱스 빌드는 곧 매일 실행으로 바꿨다.

## 만들면서 배운 점

검색 품질은 알고리즘보다 데이터에 더 크게 좌우됐다. 도구 태그에 "rg" alias가 없으면 "rg" 검색이 되지 않고, htop이 인덱스에 없으면 어떤 알고리즘으로도 찾을 수 없다. 위 표에서 고친 쿼리도 대부분 태그 추가, 시노님 정리, 누락 도구 보강으로 해결됐다.

## 이후 바뀐 점

이 글을 쓸 때 남은 과제로 꼽은 것은 llms.txt 발견율, 역방향 의존성을 이용한 필터링, 전체 도구의 stars 수집, Homebrew 설치 수 수집이었다. stars와 설치 수 수집은 [[Projects/Clidex/02-Search-Improvement|다음 글]]에서 해결했다. 필터링은 역방향 의존성 대신, formula가 실제로 명령어를 설치하는지와 연간 설치 수를 확인하는 방식으로 바꿨다.

2026년 12월 기준 [v0.5.1](https://github.com/syshin0116/clidex/blob/main/CHANGELOG.md)은 다음이 다르다.

- 도구 수가 440개에서 7,400개 이상으로 늘었다.
- 터미널에서는 pretty, 파이프에서는 YAML이 기본 출력이다. 이유는 [[Projects/Clidex/04-CLI-UX-Design|CLI UX 설계]]에 있다.
- 대화형 터미널에서는 인덱스가 없으면 첫 실행 때 자동으로 받는다.
- `clidex mcp`로 MCP 서버를 실행할 수 있어, 에이전트가 셸 명령 대신 도구 호출로 검색할 수 있다.
- 설치 명령어에 pipx, pacman, apk, scoop이 추가됐고, tldr-pages의 사용 예시도 함께 나온다.

현재 사용법은 [README](https://github.com/syshin0116/clidex/blob/main/README.md)를 기준으로 하면 된다.

- GitHub: [syshin0116/clidex](https://github.com/syshin0116/clidex)
- crates.io: [clidex](https://crates.io/crates/clidex)
