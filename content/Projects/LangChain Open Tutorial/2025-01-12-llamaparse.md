---
title: LangChain Open Tutorial - LlamaParse 튜토리얼
date: 2025-01-12
tags:
- langchain
- llamaparse
- document-parsing
- PDF
- tutorial
- llamaindex
draft: false
enableToc: true
description: "LlamaParse로 논문 PDF를 파싱해 기본 모드, 멀티모달 모드, 커스텀 지시의 출력을 비교하고 LangChain 문서로 변환하는 튜토리얼을 정리한다."
summary: "LangChain Open Tutorial에서 작성한 LlamaParse 튜토리얼을 정리한 글이다. Attention Is All You Need 논문을 기본 모드로 파싱하면 표의 행이 빠지고 수식의 지수가 평문으로 풀렸지만, 멀티모달 모드에서는 표 구조와 수식이 유지됐다. 두 모드의 설정과 커스텀 지시, 주요 파라미터, 2026년 12월 기준으로 바뀐 패키지와 요금 단위를 함께 다룬다."
published: 2025-01-12
modified: 2026-12-26
---
LlamaParse는 LlamaIndex가 만든 문서 파싱 서비스로, PDF, Word, PowerPoint, Excel 문서를 LLM이 읽기 좋은 텍스트나 Markdown으로 바꾼다. 이 글에서는 같은 논문 PDF를 기본 모드와 멀티모달 모드로 파싱하고, 자연어 지시로 출력을 바꾼다. 표와 수식이 많은 논문에서는 멀티모달 모드의 결과가 더 정확했다. 기본 모드는 표의 행을 빠뜨리고 수식의 지수를 평문으로 풀었다.

LangChain Open Tutorial에 영어로 작성한 노트북을 줄인 글이다. 전체 셀과 출력은 [GitHub 원본 노트북](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/06-DocumentLoader/12-LlamaParse.ipynb)과 [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/06-DocumentLoader/12-LlamaParse.ipynb)에 있다.

- 작성: [syshin0116](https://github.com/syshin0116)
- 피어 리뷰: [JoonHo Kim](https://github.com/jhboyo), [Jaemin Hong](https://github.com/geminii01), [leebeanbin](https://github.com/leebeanbin), [Taylor(Jihyun Kim)](https://github.com/Taylor0819), [Dooil Kwak](https://github.com/back2zion)
- 소속 프로젝트: [LangChain Open Tutorial](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial)

> [!warning] 2026년 12월 기준
> 이 글에서 쓰는 `llama-parse` 패키지는 지원이 끝났다. [PyPI 안내](https://pypi.org/project/llama-parse/)에 따르면 2026년 5월 1일까지만 유지보수했고, 후속 패키지는 `llama-cloud`이다. 새로 시작한다면 [현재 SDK로 옮기기](#현재-sdk로-옮기기)를 참고한다.

## 환경 설정

[Llama Cloud API 키](https://docs.cloud.llamaindex.ai/llamaparse/getting_started/get_an_api_key)를 발급받아 `LLAMA_CLOUD_API_KEY` 환경 변수에 넣는다. [`langchain-opentutorial`](https://github.com/LangChain-OpenTutorial/langchain-opentutorial-pypi)은 튜토리얼 공통 설정을 모은 패키지이다. 자세한 환경 설정은 [Environment Setup](https://wikidocs.net/257836)에 있다.

```python
%pip install langchain-opentutorial
```

```python
# Install required packages
from langchain_opentutorial import package

package.install(
    [
        "llama-index-core",
        "llama-parse",
        "llama-index-readers-file",
    ],
    verbose=False,
    upgrade=False,
)
```

```python
# Set environment variables
from langchain_opentutorial import set_env

set_env(
    {
        "OPENAI_API_KEY": "",
        "LANGCHAIN_API_KEY": "",
        "LANGCHAIN_TRACING_V2": "true",
        "LANGCHAIN_ENDPOINT": "https://api.smith.langchain.com",
        "LANGCHAIN_PROJECT": "LlamaParse",
        "LLAMA_CLOUD_API_KEY": "",
    }
)
```

LlamaParse는 비동기로 동작하므로 노트북에서는 이벤트 루프를 중첩할 수 있게 한다.

```python
import os
import nest_asyncio

# Allow async
nest_asyncio.apply()
```

예제 파일은 [Attention Is All You Need](https://arxiv.org/abs/1706.03762) 논문 PDF(15쪽)이다. 다음 코드로 내려받는다.

```python
import requests

FILE_PATH = "./data/1706.03762v7.pdf"

os.makedirs(os.path.dirname(FILE_PATH), exist_ok=True)
response = requests.get("https://arxiv.org/pdf/1706.03762v7")
response.raise_for_status()

with open(FILE_PATH, "wb") as file:
    file.write(response.content)
```

## 기본 파싱

`LlamaParse`를 PDF용 파서로 등록하고 `SimpleDirectoryReader`로 읽는다.

```python
from llama_parse import LlamaParse
from llama_index.core import SimpleDirectoryReader

# Configure the LlamaParse instance
parser = LlamaParse(
    result_type="markdown",  # Output format ("text", "markdown", "json", or "structured")
    num_workers=8,
    verbose=True,
    language="en",
    show_progress=True,
)

# Define a file extractor mapping file extensions to parsers
file_extractor = {".pdf": parser}

# Use SimpleDirectoryReader to parse the specified PDF file
documents = SimpleDirectoryReader(
    input_files=[FILE_PATH],  # List of files to process
    file_extractor=file_extractor,
).load_data()
```

`len(documents)`는 15이다. PDF의 한 쪽이 문서 하나가 된다. LangChain에서 쓰려면 문서 형식을 바꾼다.

```python
# Convert LlamaIndex documents to LangChain document format
docs = [doc.to_langchain_format() for doc in documents]
```

메타데이터에는 파일 정보가 들어간다.

```python
# Display metadata of the first document
docs[0].metadata
```

```text
{'file_path': 'data/1706.03762v7.pdf',
 'file_name': '1706.03762v7.pdf',
 'file_type': 'application/pdf',
 'file_size': 2215244,
 'creation_date': '2025-01-08',
 'last_modified_date': '2025-01-08'}
```

6번째 쪽(`docs[5].page_content`)에는 표와 수식이 함께 있어 파싱 품질을 보기 좋다. 기본 모드의 출력에서 표와 수식만 옮기면 다음과 같다.

```text
|Layer Type|Complexity per Layer|Sequential Operations|Maximum Path Length|
|---|---|---|---|
|Self-Attention|O(n2 · d)|O(1)|O(1)|
|Recurrent|O(k · n · d)|O(n)|O(logk(n))|
|Convolutional|O(r · n · d)|O(1)|O(n/r)|

PE(pos, 2i) = sin(pos/100002i/dmodel)
```

본문 문장은 온전하지만 표와 수식에는 오류가 있다. [논문의 Table 1](https://arxiv.org/abs/1706.03762)은 4행인데 `Self-Attention (restricted)` 행이 빠졌고, Recurrent와 Convolutional 행에는 다른 행의 값이 섞였다. `10000^(2i/d_model)`은 `100002i/dmodel`로 풀려 원래 값을 알 수 없다.

## 멀티모달 모델 파싱

멀티모달 모드는 각 쪽의 스크린샷을 외부 멀티모달 모델에 보내 화면에 보이는 대로 해석한다. 레이아웃이 복잡하거나 스캔한 문서, 이미지가 들어간 문서에 알맞다.

```mermaid
flowchart TB
    A[PDF] --> B[쪽마다 스크린샷 생성]
    B --> C[멀티모달 모델이 화면을 해석]
    C --> D[쪽별 Markdown]
    D --> E[하나의 결과로 병합]
```

```python
# Configure the LlamaParse instance to use the vendor multimodal model
multimodal_parser = LlamaParse(
    use_vendor_multimodal_model=True,
    # vendor_multimodal_model_name="openai-gpt4o", # uncomment to specify a model
    # vendor_multimodal_api_key=os.environ["OPENAI_API_KEY"], # uncomment and use your OpenAI API key(uses less llama cloud credits)
    result_type="markdown",
    language="en",
)
```

모델은 `vendor_multimodal_model_name`으로 고른다. `vendor_multimodal_api_key`에 직접 발급받은 OpenAI 키를 넣으면 Llama Cloud 크레딧을 덜 쓴다.

```python
# Parse the PDF file using the multimodal parser
parsed_docs = multimodal_parser.load_data(file_path=FILE_PATH)
```

```python
docs = [doc.to_langchain_format() for doc in parsed_docs]
```

같은 6번째 쪽의 결과이다.

```text
| Layer Type              | Complexity per Layer | Sequential Operations | Maximum Path Length |
|-------------------------|----------------------|-----------------------|---------------------|
| Self-Attention          | \( O(n^2 \cdot d) \) | \( O(1) \)            | \( O(1) \)          |
| Recurrent               | \( O(n \cdot d^2) \) | \( O(n) \)            | \( O(n) \)          |
| Convolutional           | \( O(k \cdot n \cdot d^2) \) | \( O(1) \)    | \( O(\log_k(n)) \)  |
| Self-Attention (restricted) | \( O(r \cdot n \cdot d) \) | \( O(1) \) | \( O(n/r) \)        |

PE_{\text{(pos, 2i)}} = \sin(\text{pos}/10000^{2i/d_{\text{model}}})
```

4행이 모두 있고 값도 논문과 같으며, 수식은 LaTeX로 나온다. 다만 모든 쪽이 잘 나온 것은 아니다. 어텐션 시각화가 있는 마지막 두 쪽은 본문 대신 `NO_CONTENT_HERE`만 반환했다. 메타데이터도 비어 있어(`metadata={}`) 파일 이름이나 쪽 번호가 필요하면 직접 넣어야 한다.

| 비교 항목 | 기본 모드 | 멀티모달 모드 |
|---|---|---|
| 6번째 쪽 표 | 4행 중 3행, 값이 섞임 | 4행 모두 논문과 일치 |
| 수식 | 지수와 아래첨자가 평문으로 풀림 | LaTeX |
| 그림 위주의 마지막 두 쪽 | 원본 노트북에서 출력하지 않음 | `NO_CONTENT_HERE` |
| 메타데이터 | 파일 정보 포함(`SimpleDirectoryReader`) | 없음(`load_data` 직접 호출) |

논문 한 편의 결과이므로 다른 문서에서는 표와 수식이 있는 쪽을 골라 두 모드를 먼저 비교하는 편이 안전하다.

## 커스텀 파싱 지시

`parsing_instruction`에 자연어로 지시하면 출력 내용을 바꿀 수 있다. 여기서는 쪽마다 요약하도록 했다.

```python
# Configure parsing instruction
parsing_instruction = "You are parsing a research paper. Summarize content of each page in markdown format."

# LlamaParse configuration
parser = LlamaParse(
    use_vendor_multimodal_model=True,
    # vendor_multimodal_model_name="openai-gpt4o",
    # vendor_multimodal_api_key=os.environ["OPENAI_API_KEY"],
    result_type="markdown",
    language="en",
    parsing_instruction=parsing_instruction,
)

# Parse pdf file
parsed_docs = parser.load_data(file_path=FILE_PATH)

# Convert to langchain documents
docs = [doc.to_langchain_format() for doc in parsed_docs]
```

첫 쪽의 출력은 원문 대신 요약이다.

```text
**Title:** Attention Is All You Need

**Abstract Summary:**

The paper introduces the Transformer, a novel neural network architecture based solely on attention mechanisms, eliminating the need for recurrence and convolutions. (이하 생략)
```

요약은 원문을 대체하므로 RAG 색인에 쓴다면 원문을 파싱한 결과도 따로 보관해야 한다.

## 주요 파라미터

`llama-parse` 0.5.x 기준이다. 대부분은 기본 설정만 바꾸면 된다.

| 파라미터 | 설명 | 기본값 |
|---|---|---|
| `api_key` | API 인증 키 | 필수 |
| `base_url` | API 주소 | `DEFAULT_BASE_URL` |
| `result_type` | 결과 형식. `text`, `markdown`, `json`, `structured` | `text` |
| `language` | 문서 텍스트의 언어 | `en` |
| `num_workers` | API 요청 병렬 작업자 수(1~9) | 4 |
| `check_interval` | 작업 상태 확인 간격(초) | 1 |
| `max_timeout` | 작업 완료를 기다리는 최대 시간(초) | 2000 |
| `ignore_errors` | 파싱 오류를 건너뜀 | True |
| `split_by_page` | 쪽 단위로 결과를 나눔 | True |
| `show_progress` | 여러 파일을 처리할 때 진행 상황 표시 | True |
| `verbose` | 자세한 진행 로그 출력 | True |

문서 특성에 따라 다음 파라미터를 추가로 쓴다.

| 용도 | 파라미터 | 설명 | 기본값 |
|---|---|---|---|
| 파싱 모드 | `auto_mode` | 쪽마다 알맞은 모드를 자동 선택 | False |
| 파싱 모드 | `auto_mode_trigger_on_image_in_page` | 이미지가 있는 쪽을 premium 모드로 처리 | False |
| 파싱 모드 | `auto_mode_trigger_on_table_in_page` | 표가 있는 쪽을 premium 모드로 처리 | False |
| 파싱 모드 | `auto_mode_trigger_on_text_in_page` | 지정한 텍스트가 있는 쪽을 premium 모드로 처리 | None |
| 파싱 모드 | `auto_mode_trigger_on_regexp_in_page` | 정규식과 일치하는 쪽을 premium 모드로 처리 | None |
| 파싱 모드 | `premium_mode` | 가장 정교한 파싱 사용 | False |
| 파싱 모드 | `fast_mode` | OCR과 표 재구성을 생략해 속도를 높임 | False |
| 멀티모달 | `use_vendor_multimodal_model` | 외부 멀티모달 모델 사용 | False |
| 멀티모달 | `vendor_multimodal_model_name` | 모델 이름. 예: `openai-gpt4o` | None |
| 멀티모달 | `vendor_multimodal_api_key` | 모델 제공사의 API 키 | None |
| 추출 | `disable_ocr` | OCR을 끄고 선택 가능한 텍스트만 추출 | False |
| 추출 | `disable_image_extraction` | 이미지 추출을 생략해 속도를 높임 | False |
| 추출 | `extract_charts` | 차트를 추출하거나 표시 | False |
| 추출 | `extract_layout` | 레이아웃 정보 포함 | False |
| 추출 | `annotate_links` | 링크의 URL을 표시 | False |
| 추출 | `continuous_mode` | 여러 쪽에 걸친 표의 품질 개선 | False |
| 추출 | `guess_xlsx_sheet_names` | Excel 시트 이름 추론 | False |
| 출력 | `page_separator` | 쪽 구분 문자열 | None |
| 출력 | `structured_output` | JSON 같은 구조화 형식으로 출력 | False |
| 출력 | `structured_output_json_schema` | 구조화 출력에 쓸 JSON 스키마 | None |
| 출력 | `structured_output_json_schema_name` | 미리 정의된 스키마 이름 | None |
| 출력 | `parsing_instruction` | 파싱 지시문 | `""` |
| 범위 | `target_pages` | 파싱할 쪽 번호(쉼표 구분) | None |
| 범위 | `max_pages` | 파싱할 최대 쪽수 | None |
| 범위 | `bbox_top`, `bbox_bottom`, `bbox_left`, `bbox_right` | 추출 영역의 여백(0~1) | None |
| 범위 | `skip_diagonal_text` | 대각선으로 놓인 텍스트 무시 | False |
| 연동 | `webhook_url` | 작업이 끝나면 호출할 URL | None |
| 연동 | `output_s3_path_prefix` | 결과를 올릴 S3 경로 | None |
| 연동 | `custom_client` | 요청에 쓸 HTTPX 클라이언트 | None |
| 캐시 | `invalidate_cache` | 캐시를 무시하고 다시 파싱 | False |
| 캐시 | `do_not_cache` | 결과를 캐시하지 않음 | False |

## 현재 SDK로 옮기기

2026년 12월 기준 [공식 Quickstart](https://developers.llamaindex.ai/llamaparse/quickstart/)는 `llama-cloud` 패키지를 사용한다. 모드를 개별 파라미터로 고르던 방식은 `tier` 선택으로 바뀌었다.

```python
# pip install "llama-cloud>=1.0"
from llama_cloud import LlamaCloud

client = LlamaCloud()  # LLAMA_CLOUD_API_KEY 환경 변수를 사용

file = client.files.create(file="./data/1706.03762v7.pdf", purpose="parse")
result = client.parsing.parse(
    file_id=file.id,
    tier="agentic",
    version="latest",
    expand=["markdown"],
)
print(result.markdown.pages[5].markdown)
```

요금 단위도 달라졌다. 작성 당시에는 하루 1,000쪽까지 무료였다. 지금은 [월 10,000 크레딧을 무료로 제공](https://developers.llamaindex.ai/llamaparse/general/billing/)하고, [쪽당 크레딧](https://developers.llamaindex.ai/llamaparse/general/pricing/)은 Fast 1, Cost-effective 3, Agentic 10, Agentic Plus 25이다. Agentic으로만 파싱하면 한 달에 1,000쪽을 무료로 처리할 수 있다.

## 참고 자료

- [LlamaParse: Getting Started](https://docs.cloud.llamaindex.ai/llamaparse/getting_started)
- [LlamaCloud](https://cloud.llamaindex.ai)
