---
title: 문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용 연구
date: 2024-06-08
tags:
- AI
- rag
- multimodal
- PDF
- pdf-parser
draft: false
enableToc: true
description: PDF에서 표와 그림을 추출하기 어려운 이유를 정리하고, unstructured로 요소를 분리해 요약과 원본을 저장하는 코드를 설명한다.
summary: "PDF 텍스트 추출의 어려움은 무엇을 추출할지 정해야 하는 문제와 PDF가 구조를 저장하지 않아 생기는 문제로 나뉜다. 두 문제를 정리하고, unstructured로 텍스트, 표, 이미지를 분리한 뒤 LLM으로 요약해 벡터 스토어와 문서 저장소에 나눠 담는 과정을 코드로 설명한다."
published: 2024-06-08
modified: 2026-12-25
---
PDF 문서의 표와 그림을 RAG에서 쓰려면 먼저 문서를 텍스트, 표, 이미지로 나눠야 한다. 이 글은 PDF에서 이 작업이 어려운 이유와, `unstructured`로 요소를 추출하고 LLM으로 요약해 저장하는 코드를 정리한다. 목표는 두 가지였다.

1. 답변을 생성할 때 관련 있는 시각 자료를 찾아 함께 제시한다.
2. 시각 자료에 담긴 정보를 LLM이 이해하고 답변에 사용한다.

이미지를 직접 임베딩하는 방식, 요약으로 검색하는 방식, ColPali의 비교는 [[문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용|시각 자료를 활용하는 RAG 방식 비교]]에서 다룬다. 여기서는 그중 요약으로 검색하고 원본을 전달하는 방식을 구현한다.

## PDF 텍스트 추출이 어려운 이유

### 추출 기준을 먼저 정해야 하는 항목

[PyPDF2 문서](https://pypdf2.readthedocs.io/)는 정답이 하나로 정해지지 않는 항목을 나열한다. RAG에 쓸 때는 검색과 답변에 미치는 영향을 보고 기준을 정한다.

| 항목 | 정해야 할 것 |
|---|---|
| 단락 | 원본의 줄바꿈을 유지할지, 한 블록으로 합칠지 |
| 페이지 번호, 헤더, 푸터 | 추출물에 포함할지 |
| 개요(목차) | 추출할지 |
| 서식 | 굵은 글씨와 기울임꼴을 표시할지 |
| 표 | 건너뛸지, 텍스트만 추출할지, Markdown이나 HTML로 구조를 남길지, 병합된 셀을 어떻게 표현할지 |
| 캡션 | 이미지와 표의 캡션을 포함할지 |
| 합자 | [U+FB00](https://www.compart.com/de/unicode/U+FB00) 기호 'ﬀ'를 그대로 둘지, ASCII 문자 'ff'로 바꿀지 |
| SVG 이미지 | 안에 있는 텍스트를 추출할지 |
| 수학 공식 | 인덱스와 중첩된 분수를 어떻게 표현할지 |
| 공백 문자 | 3cm의 세로 공백과 가로 공백을 줄바꿈과 공백 몇 개로 바꿀지, 탭을 쓸지 |
| 각주 | 여러 페이지를 추출할 때 어디에 둘지 |
| 하이퍼링크, 메타데이터 | 추출할지, 어떤 형식으로 어디에 둘지 |
| 선형화 | 단락 사이에 떠 있는 그림의 텍스트를 단락 중간에 넣을지, 단락 뒤에 둘지 |

합자를 그대로 두면 'effect'를 검색해도 'eﬀect'가 일치하지 않고, 헤더와 푸터를 남기면 모든 청크에 같은 문구가 섞인다.

### PDF 저장 방식에서 생기는 문제

표는 대개 절대 좌표에 배치된 텍스트일 뿐이고, 글자마다 좌표가 따로 지정된 경우도 있다. 행과 열이라는 정보가 파일에 없으므로 좌표에서 추정해야 한다.

텍스트로 보이는 내용이 이미지로만 들어 있기도 하다. 스캔 문서에는 이미지 뒤에 OCR 텍스트 레이어가 붙어 있을 수 있지만, OCR이 틀렸는지는 텍스트 추출기가 알 수 없다. PyPDF2는 OCR 소프트웨어가 아니므로 이미지에서 텍스트를 추출하지 못한다.

> [!note] 2026년 12월 기준
> PyPDF2는 3.0.x를 끝으로 [개발이 pypdf로 옮겨졌다](https://pypi.org/project/PyPDF2/). 위 항목은 [pypdf 문서](https://pypdf.readthedocs.io/en/stable/user/extract-text.html)에 이어진다.

## 처리 흐름

```mermaid
flowchart TB
    P[PDF] --> E[partition_pdf로 요소 추출]
    E --> T[텍스트와 표]
    E --> I[이미지]
    T --> S[LLM 요약]
    I --> V[다중 모달 LLM 요약]
    S --> VS[(Vectorstore: 요약 임베딩)]
    V --> VS
    T -->|원본| DS[(Docstore)]
    I -->|원본| DS
```

요약은 검색에만 쓰고, 답변 LLM에는 Docstore에서 꺼낸 원본을 전달한다. PDF 로더로는 이미지 추출 기능이 있는 `partition_pdf`를 제공하는 `unstructured`를 골랐다. 다른 로더와의 차이는 [[RAG용 PDF Loader 비교]]에 있다.

아래 코드에서 import와 `encode_image`, `image_summarize` 같은 보조 함수는 생략했다.

## 요소 추출과 분류

### PDF에서 텍스트, 표, 이미지 추출

```python
def extract_pdf_elements(path, fname):
    """
    PDF 파일에서 이미지, 테이블, 그리고 텍스트 조각을 추출한다.
    path: 이미지(.jpg)를 저장할 파일 경로
    fname: 파일 이름
    """
    return partition_pdf(
        filename=os.path.join(path, fname),
        extract_images_in_pdf=True, # PDF 내 이미지 추출 활성화
        infer_table_structure=True, # 테이블 구조 추론 활성화
        chunking_strategy="by_title", # 제목별로 텍스트 조각화
        max_characters=4000, # 최대 문자 수
        new_after_n_chars=3800, # 이 문자 수 이후에 새로운 조각 생성
        combine_text_under_n_chars=2000, # 이 문자 수 이하의 텍스트는 결합
        image_output_dir_path=path, # 이미지 출력 디렉토리 경로
    )
```

`chunking_strategy="by_title"`은 제목이 바뀌는 지점에서 청크를 나눠 서로 다른 절의 내용이 섞이지 않게 한다. 청크는 최대 4,000자이고, 3,800자를 넘으면 새 청크를 시작하며, 2,000자보다 짧은 조각은 합친다.

> [!note] 2026년 12월 기준
> [unstructured 문서](https://docs.unstructured.io/open-source/core-functionality/partitioning)에 따르면 이미지와 표를 추출하려면 `strategy="hi_res"`를 지정해야 한다. `extract_images_in_pdf`는 `extract_image_block_types=["Image", "Table"]`로 대체되는 중이고, 저장 경로는 `extract_image_block_output_dir`로 지정한다.

### 표와 텍스트 분류

```python
def categorize_elements(raw_pdf_elements):
    """
    PDF에서 추출된 요소를 테이블과 텍스트로 분류한다.
    raw_pdf_elements: unstructured.documents.elements의 리스트
    """
    tables = [] # 테이블 저장 리스트
    texts = [] # 텍스트 저장 리스트
    for element in raw_pdf_elements:
        if "unstructured.documents.elements.Table" in str(type(element)):
            tables.append(str(element)) # 테이블 요소 추가
        elif "unstructured.documents.elements.CompositeElement" in str(type(element)):
            texts.append(str(element)) # 텍스트 요소 추가
    return texts, tables
```

`str(element)`는 표의 텍스트만 반환하므로 행과 열 구조가 사라진다. `infer_table_structure=True`로 추출한 표는 `element.metadata.text_as_html`에 HTML 구조가 들어 있으니, 요약과 답변에는 이 값을 넘기는 편이 낫다.

## 검색용 요약 생성

### 텍스트와 표 요약

텍스트는 그대로 임베딩해도 검색되므로 요약 여부를 `summarize_texts`로 고르고, 표는 항상 요약한다.

```python
def generate_text_summaries(texts, tables, summarize_texts=False):
    """
    텍스트 요소 요약
    texts: 문자열 리스트
    tables: 문자열 리스트
    summarize_texts: 텍스트 요약 여부를 결정. True/False
    """
    
    # 프롬프트 설정
    prompt_text = """You are an assistant tasked with summarizing tables and text for retrieval. \
    These summaries will be embedded and used to retrieve the raw text or table elements. \
    Give a concise summary of the table or text that is well optimized for retrieval. Table or text: {element} """
    prompt = ChatPromptTemplate.from_template(prompt_text)
    
    # 텍스트 요약 체인
    model = ChatOpenAI(temperature=0, model="gpt-4")
    summarize_chain = {"element": lambda x: x} | prompt | model | StrOutputParser()
    
    # 요약을 위한 빈 리스트 초기화
    text_summaries = []
    table_summaries = []
    
    # 제공된 텍스트에 대해 요약이 요청되었을 경우 적용
    if texts and summarize_texts:
        text_summaries = summarize_chain.batch(texts, {"max_concurrency": 5})
    elif texts:
        text_summaries = texts
    
    # 제공된 테이블에 적용
    if tables:
        table_summaries = summarize_chain.batch(tables, {"max_concurrency": 5})
    
    return text_summaries, table_summaries
```

### 이미지 요약

이미지마다 요약과 base64 문자열을 함께 만든다. 요약은 임베딩하고, base64 문자열은 답변 단계에서 다중 모달 LLM에 전달한다.

```python
def generate_img_summaries(path):
    """
    이미지에 대한 요약과 base64 인코딩된 문자열을 생성한다.
    path: Unstructured에 의해 추출된 .jpg 파일 목록의 경로
    """
    
    # base64로 인코딩된 이미지를 저장할 리스트
    img_base64_list = []
    
    # 이미지 요약을 저장할 리스트
    image_summaries = []
    
    # 요약을 위한 프롬프트
    prompt = """You are an assistant tasked with summarizing images for retrieval. \
    These summaries will be embedded and used to retrieve the raw image. \
    Give a concise summary of the image that is well optimized for retrieval."""
    
    # 이미지에 적용
    for img_file in sorted(os.listdir(path)):
        if img_file.endswith(".jpg"):
            img_path = os.path.join(path, img_file)
            base64_image = encode_image(img_path)
            img_base64_list.append(base64_image)
            image_summaries.append(image_summarize(base64_image, prompt))
    
    return img_base64_list, image_summaries
```

요약에 실리지 않은 내용은 검색되지 않는다. 차트가 많은 문서라면 프롬프트에 축, 단위, 범례, 주요 수치를 포함하라고 추가한다. 로고나 장식 이미지까지 요약하면 비용과 노이즈가 늘어나므로 크기나 종류로 먼저 거른다.

## 요약과 원본 저장

- Docstore: 원본 텍스트, 표, 이미지
- Vectorstore: 요약의 임베딩 벡터

이미지는 추출 시 파일로 저장되므로, 파일 경로를 관련 텍스트 중간에 넣어 두면 텍스트가 검색됐을 때 그림을 함께 찾을 수도 있다. 두 저장소는 같은 문서 ID로 연결한다. LangChain에서는 MultiVector Retriever가 이 연결을 맡으며, 동작은 [[문서(pdf 등) 내 시각 자료와 텍스트의 추출 및 활용|방식 비교 글의 MultiVector Retriever 절]]에 정리했다.

## 참조

- [유튜브 테디노트: GPT4o를 사용하여 PDF 내 표와 이미지를 참고하여 답변하는 멀티모달 RAG](https://youtu.be/U_f4-Br3_Y0?si=Q-cRhXih576BoDcg)
- [DeepLearning.AI: building-multimodal-search-and-rag](https://learn.deeplearning.ai/courses/building-multimodal-search-and-rag)
- [PyPDF2 Documentation](https://pypdf2.readthedocs.io/)
- https://www.youtube.com/watch?v=U_f4-Br3_Y0
- [Medium: Multimodal RAG using Langchain Expression Language And GPT4-Vision](https://medium.aiplanet.com/multimodal-rag-using-langchain-expression-language-and-gpt4-vision-8a94c8b02d21)
- [LangChain: How to pass multimodal data directly to models](https://python.langchain.com/v0.2/docs/how_to/multimodal_inputs/)
- [https://paperswithcode.com/paper/llava-uhd-an-lmm-perceiving-any-aspect-ratio](https://paperswithcode.com/paper/llava-uhd-an-lmm-perceiving-any-aspect-ratio)
- [https://huggingface.co/docs/transformers/en/model_doc/llava](https://huggingface.co/docs/transformers/en/model_doc/llava)
- [https://github.com/langchain-ai/langchain/blob/master/cookbook/multi_modal_output_agent.ipynb](https://github.com/langchain-ai/langchain/blob/master/cookbook/multi_modal_output_agent.ipynb)
