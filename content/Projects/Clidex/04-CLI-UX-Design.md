---
title: "Clidex CLI UX 설계: 좋은 엔진을 좋은 제품으로 바꾸는 마지막 20%"
date: 2026-04-07
modified: 2026-12-23
tags:
  - Projects
  - Rust
  - CLI
  - AI-Agent
  - ux
  - API-Design
draft: false
enableToc: true
description: "Clidex CLI의 출력 포맷 전환, score 스키마, exit code, 인덱스 자동 다운로드 규칙을 사람과 에이전트가 함께 쓸 수 있게 정한 과정."
summary: "CLI 도구 검색기 Clidex는 검색 품질을 끌어올린 뒤에도 실제로 써보면 문제가 남아 있었다. 첫 실행이 에러로 끊기고, 출력 포맷이 사용자에 맞지 않고, 빈 결과에서 다음 행동을 알 수 없고, 파이프라인이 의도치 않게 중단됐다. 이 글은 터미널 감지, 출력 스키마, exit code, 자동 다운로드를 두고 내린 네 가지 설계 판단을 기록한다."
published: 2026-04-07
---

Clidex는 AI 에이전트가 쓸 CLI 도구를 찾아주는 검색기다. [[Projects/Clidex/03-Search-Quality-Hardening|이전 글]]까지는 검색 품질을 다뤘고, 이 글은 사람과 에이전트가 실제로 Clidex를 쓸 때 부딪힌 문제를 다룬다. 검색 결과가 좋아져도 첫 실행이 에러로 끝나거나 스크립트가 빈 결과에서 멈추는 문제는 그대로였다.

| 문제 | 정한 규칙 |
|---|---|
| 사람이 읽기 어려운 YAML이 기본 출력 | stdout이 터미널이면 pretty, 아니면 YAML |
| `--score`를 붙이면 `Tool` 스키마가 달라짐 | 점수는 별도 래퍼에 두고 기본 출력은 모든 명령에서 같은 스키마 |
| 빈 결과가 exit code 1이라 스크립트가 중단됨 | 탐색 명령의 빈 결과는 0, 특정 대상 조회 실패는 1 |
| 설치 직후 첫 검색이 인덱스 없음 에러로 끝남 | 대화형 터미널에서만 인덱스를 자동 다운로드 |

## 출력 포맷은 stdout이 터미널인지 보고 정한다

Clidex의 tagline은 "CLI tool discovery for AI agents"다. 에이전트가 파싱할 수 있도록 YAML을 기본 출력으로 잡았다.

```bash
$ clidex "json processor"
- name: jq
  desc: JSON processor
  category: Data Manipulation > Processors
  tags:
  - json
  - processor
  - jq
  install:
    brew: brew install jq
  # ... 10개 결과 × 15줄 = 150줄의 YAML
```

사람이 터미널에서 150줄짜리 YAML을 읽기는 어렵다. 읽기 좋은 출력을 보려면 `--pretty`를 매번 붙여야 했다. 그렇다고 pretty를 기본으로 바꾸면 `clidex "json" | yq ...`처럼 YAML을 파싱하는 에이전트 파이프라인이 깨진다.

그래서 stdout이 터미널에 연결됐는지 감지해 기본값을 나눴다.

```rust
fn get_format(pretty: bool, json: bool, yaml: bool) -> Format {
    if pretty {
        Format::Pretty
    } else if json {
        Format::Json
    } else if yaml {
        Format::Yaml
    } else if atty::is(atty::Stream::Stdout) {
        Format::Pretty // 터미널 → 사람이 보고 있다
    } else {
        Format::Yaml   // 파이프/리다이렉션 → 기계가 읽는다
    }
}
```

터미널에서 직접 실행하면 pretty, 파이프나 리다이렉션이면 YAML이 나온다. `--yaml`, `--json`, `--pretty`를 명시하면 항상 그 포맷을 쓴다. `ls`가 터미널에서는 컬럼으로, 파이프에서는 한 줄씩 출력하고 `grep`이 터미널에서만 색을 입히는 것과 같은 UNIX 관례다.

```bash
# 터미널에서 - 사람이 읽기 좋은 포맷
$ clidex "json processor"
  jq                ★ 34.0k  Data Manipulation > Processors
  JSON processor
  $ brew install jq

# 파이프로 - 에이전트가 파싱할 수 있는 포맷
$ clidex "json processor" | head -3
- name: jq
  desc: JSON processor
  category: Data Manipulation > Processors
```

같은 명령어인데 출력이 달라서 처음 보면 혼란스러울 수 있다. 스크립트에서는 포맷을 명시하는 편이 안전하다.

코드에 쓴 `atty` 크레이트는 [개발이 중단됐고](https://rustsec.org/advisories/RUSTSEC-2024-0375.html), Rust 1.70부터는 표준 라이브러리의 `std::io::IsTerminal`을 권장한다. 2026년 12월 기준 Clidex도 `IsTerminal`을 쓴다.

## score는 Tool 스키마와 분리한다

에이전트는 검색 결과를 받으면 각 결과를 얼마나 신뢰할지 판단해야 한다. 순서만으로는 1위와 2위의 차이를 알 수 없어서 relevance score를 노출하기로 했다. 첫 구현에서는 `--score` 플래그가 있으면 `Tool` 객체에 `score` 필드를 넣었다.

```rust
// 첫 번째 구현: Tool 객체에 score 주입
let mut v = serde_json::to_value(&r.tool).unwrap_or_default();
if let Some(obj) = v.as_object_mut() {
    obj.insert("score".to_string(), serde_json::json!(r.score));
}
```

이렇게 하면 `info`, `compare`, `trending`은 순수 `Tool`을 반환하는데 `search`만 `Tool`에 점수가 섞인 객체를 반환한다. 에이전트가 쓴 파서는 명령에 따라 다르게 동작한다.

```python
# 이 코드가 search에서는 되고 info에서는 안 되는 건 왜?
result = yaml.safe_load(output)
for tool in result:
    if tool.get("score", 0) > 50:  # info 결과에는 score가 없다
        install(tool["install"]["brew"])
```

`Tool`은 도구의 정적 메타데이터이고 `score`는 특정 쿼리에 매긴 검색 엔진의 판단이다. 수명과 의미가 다르므로 검색 결과 전용 래퍼로 분리했다.

```rust
#[derive(serde::Serialize)]
struct SearchResultOutput<'a> {
    score: f64,
    #[serde(flatten)]
    tool: &'a Tool,
}
```

```json
// --score 있을 때
[{"score": 67.8, "name": "jq", "desc": "JSON processor", ...}]

// --score 없을 때 (info, compare, trending과 동일한 스키마)
[{"name": "jq", "desc": "JSON processor", ...}]
```

`--score`를 쓰지 않는 한 모든 명령의 출력 스키마가 같다. 에이전트는 파서 하나로 모든 명령의 결과를 처리할 수 있고, 점수가 필요할 때만 최상위에 `score` 필드가 하나 추가된다. CLI의 stdout도 API 응답처럼 파싱하는 쪽이 의존하는 계약이라서, 기본 형태를 유지하고 새 정보는 덧붙이는 방식을 택했다.

## 빈 결과는 에러로 처리하지 않는다

이전 코드는 검색 결과가 없으면 exit code 1로 끝났다.

```rust
if results.is_empty() {
    eprintln!("No tools found for: {query}");
    std::process::exit(1);
}
```

`clidex "blockchain mining rig"`에 맞는 도구가 없다면 빈 결과가 올바른 응답이다. 이를 에러로 처리하면 `set -e`를 쓰는 스크립트가 중단된다.

```bash
set -e  # 대부분의 CI 스크립트에 있는 설정
RESULT=$(clidex "csv to json" --yaml)
# 결과가 비면 exit 1 → 스크립트 전체 중단
```

명령이 여러 결과를 탐색하는지, 특정 대상을 조회하는지에 따라 exit code를 나눴다.

| 동작 | 이전 | 이후 | 이유 |
|------|:---:|:---:|------|
| `search` (빈 결과) | 1 | 0 | 검색했는데 없었다는 정상 응답 |
| `--category` (빈 결과) | 1 | 0 | 카테고리 탐색도 마찬가지 |
| `trending` (빈 결과) | 1 | 0 | 조건에 맞는 도구가 없을 뿐 |
| `info foo` (도구 없음) | 1 | 1 | "foo"를 지목한 조회가 실패함 |
| `compare foo bar` (둘 다 없음) | 1 | 1 | 지목한 대상이 모두 없음 |
| 인덱스 파일 없음 (비대화형) | 1 | 1 | 검색을 실행할 수 없는 상태 |
| 인덱스 파일 없음 (대화형) | 1 | 0 | 자동 다운로드 후 검색 |

이후 버전에서는 실패 원인도 구분하도록 코드를 나눴다. 2026년 12월 기준 [`main.rs`](https://github.com/syshin0116/clidex/blob/main/src/main.rs)는 인덱스를 쓸 수 없으면 3, 지목한 도구가 없으면 4, 업데이트에 실패하면 5를 반환한다. 빈 검색 결과는 그대로 0이다.

`grep`은 다른 규칙을 쓴다. [POSIX 명세](https://pubs.opengroup.org/onlinepubs/9699919799/utilities/grep.html)에서 0은 매칭 있음, 1은 매칭 없음, 1보다 큰 값은 에러다. `if grep -q ...`처럼 매칭 여부를 조건문에 바로 쓰기에는 좋지만, `set -e` 환경에서는 매칭이 없을 때 스크립트가 중단된다. Clidex는 결과를 파싱해서 쓰는 도구라 `jq`, `fd`처럼 빈 결과를 0으로 처리했다. 대신 결과가 비었는지는 호출하는 쪽이 출력을 보고 판단해야 한다.

### 빈 결과에는 다음 행동을 제안한다

이전에는 `No tools found for: csv` 한 줄만 나왔다. 이제 여러 단어로 된 쿼리라면 단어 하나씩 다시 검색해 결과가 나오는 단어를 알려준다.

```rust
fn suggest_on_empty(query: &str, tools: &[Tool]) {
    eprintln!("No tools found for: {query}");

    // multi-word 쿼리면 단어 하나씩 재검색 시도
    let words: Vec<&str> = query.split_whitespace().collect();
    if words.len() > 1 {
        for word in &words {
            if word.len() <= 2 { continue; }
            let partial = search::search(tools, word, 3);
            if !partial.is_empty() {
                let names: Vec<&str> = partial.iter()
                    .map(|r| r.tool.name.as_str()).collect();
                eprintln!("  Tip: try `clidex \"{word}\"` → {}", names.join(", "));
                return;
            }
        }
    }
    eprintln!("  Tip: try broader terms or `clidex --categories` to browse");
}
```

```bash
$ clidex "nonexistent json tool"
# json이 매칭되므로 결과가 나옴

$ clidex "xyzzyplugh42"
No tools found for: xyzzyplugh42
  Tip: try broader terms or `clidex --categories` to browse
```

`info`에서는 fuzzy 검색으로 유사한 이름을 제안한다.

```bash
$ clidex info ripgrpe
Tool not found: ripgrpe
  Did you mean: ripgrep
```

## 인덱스는 대화형 터미널에서만 자동으로 받는다

Clidex를 설치하고 바로 `clidex "json"`을 실행하면 에러가 났다.

```
Error: Index not found at /home/user/.clidex/index.yaml.
Run `clidex update` to download it.
```

`clidex update`를 먼저 실행해야 한다는 것을 사용자가 알아내야 했다. 첫 구현에서는 인덱스가 없으면 무조건 다운로드하게 했다.

```rust
async fn load_or_download() -> Result<Index, String> {
    match index::load_index() {
        Ok(i) => Ok(i),
        Err(_) if !config::index_path().exists() => {
            eprintln!("Index not found. Downloading...");
            let count = index::update_index().await?;
            eprintln!("Index downloaded: {count} tools");
            index::load_index()
        }
        Err(e) => Err(e),
    }
}
```

이 구현에서는 읽기로 보이는 검색 명령이 네트워크 요청을 보내고, 디렉토리를 만들고, ~2MB 파일을 쓴다. 터미널에서는 편하지만 CI에서는 장애 원인이 될 수 있다.

```bash
# CI에서 실행 - 인덱스 파일이 없으면 네트워크 호출 시도
# 네트워크 차단된 환경이면 타임아웃으로 빌드 지연
docker run --network=none myapp clidex "json"
```

그래서 stdin이 터미널일 때만 자동으로 다운로드한다.

```rust
async fn load_or_download() -> Result<Index, String> {
    match index::load_index() {
        Ok(i) => Ok(i),
        Err(_) if !config::index_path().exists() => {
            if atty::is(atty::Stream::Stdin) {
                // 대화형 터미널 - 자동 다운로드
                eprintln!("Index not found. Downloading...");
                let count = index::update_index().await?;
                eprintln!("Index downloaded: {count} tools");
                index::load_index()
            } else {
                // 비대화형 (CI, 파이프) - 에러 메시지만
                Err(format!(
                    "Index not found at {}. Run `clidex update` first.",
                    config::index_path().display()
                ))
            }
        }
        Err(e) => Err(e),
    }
}
```

| 환경 | stdin TTY | 동작 |
|------|-----------|------|
| 터미널에서 직접 실행 | true | 자동 다운로드 + 진행 표시 |
| 터미널에서 실행한 스크립트 | true (터미널을 상속) | 자동 다운로드 + 진행 표시 |
| CI, `-t` 없이 실행한 Docker | false | 에러 메시지 + `clidex update` 안내 |
| `echo "json" \| clidex` | false | 에러 메시지 + `clidex update` 안내 |

stdin은 사람이 보고 있는지를 추정하는 값일 뿐이다. 스크립트도 터미널에서 실행하면 stdin을 물려받아 자동 다운로드가 동작한다. 네트워크 요청을 확실히 피하거나 결과를 예측할 수 있어야 하는 환경에서는 설치 단계에서 `clidex update`를 미리 실행하는 것이 안전하다. 터미널 없이 명령을 실행하는 에이전트도 첫 실행에서는 에러와 안내 메시지를 받는다.

## category 필터는 세 번째 구현에서 맞았다

`--category` 필터는 조건 하나짜리 코드지만, 처음에는 너무 넓었고 다음에는 너무 좁아서 두 번 고쳤다.

첫 구현은 substring 검색이었다.

```rust
tools.filter(|t| t.category.to_lowercase().contains(&cat_lower))
```

"File"로 필터하면 "File Management"와 함께 "Text Filters"도 나온다. 그래서 단어의 시작만 비교하도록 바꿨다.

```rust
tool_cat == cat_lower
    || tool_cat.starts_with(&format!("{} > ", cat_lower))  // 계층 prefix
    || tool_cat.starts_with(&format!("{} ", cat_lower))    // 단어 prefix
```

"Text Filters"는 빠졌지만 이번에는 `--category docker`로 "Development > Docker"를 찾을 수 없었다. "docker"가 전체 카테고리 이름의 시작이 아닌 마지막 단계에 있기 때문이다. 마지막 단계도 비교하는 조건을 추가했다.

```rust
tool_cat == cat_lower
    || tool_cat.starts_with(&format!("{} > ", cat_lower))
    || tool_cat.starts_with(&format!("{} ", cat_lower))
    // 3단계 추가: 마지막 세그먼트 매칭
    || tool_cat.ends_with(&format!(" > {}", cat_lower))
    || tool_cat.rsplit(" > ").next()
        .is_some_and(|leaf| leaf.starts_with(&cat_lower))
```

이 문제는 CLI로 직접 `--category docker`를 쳐보고 결과가 비어 있는 것을 본 뒤에야 알았다. 단위 테스트는 이미 알고 있는 조건만 검증하므로 미리 잡을 수 없었다. 대신 2단계에서 추가한 단위 테스트(`filter_category_no_false_positive`)로 새 조건이 기존 동작을 깨지 않는지 확인했다.

## 함께 바꾼 것

- 검색 결과에 install 명령을 보여준다. 기존에는 `clidex info jq`를 추가로 실행해야 했다.
- `terminal_size` crate로 터미널 너비를 감지해 긴 설명을 자른다. 기존에는 200자짜리 설명이 한 줄로 쏟아졌다.
- `clidex "csv"`와 같은 동작을 하는 `search` 서브커맨드를 추가했다. `clidex search "monitor" --category system -n 5`처럼 필터와 조합할 때 더 명시적이다.
- `clidex categories git`으로 173개 카테고리의 이름을 필터링한다.
- `trending --updated-since 2026-01-01`로 최근 활동이 있는 도구만 볼 수 있다. 처음 이름은 `--since`였지만 인기 성장률로 오해할 수 있어, 저장소 활동 날짜 필터라는 뜻이 드러나게 바꿨다.

## 다음 단계

- `build_index.rs` 모듈 분리: 2,464줄 단일 파일이 전체 코드의 61%. 데이터 소스별 모듈로 분리 필요
- scoring 함수 분리: 250줄 단일 함수에 12개 시그널이 섞여 있음. 단위 테스트가 생겨 분리하기 쉬워짐
- `.expect()` 제거: `output.rs`의 직렬화 `.expect()` 6개를 `Result` 전파로 교체
- 인덱스 로딩 성능: 5,277개 도구 인덱스 YAML 파싱에 ~200ms. memory-mapped file이나 binary format 검토

GitHub: [syshin0116/clidex](https://github.com/syshin0116/clidex)
