---
title: LiteParse - LlamaIndex가 오픈소스로 공개한 초경량 PDF 파서
date: 2026-03-26
tags:
  - pdf-parser
  - document-ai
  - rag
  - llamaindex
  - typescript
  - ocr
draft: false
enableToc: true
description: "LlamaIndex가 공개한 TypeScript PDF 파서 LiteParse v1.3.0을 분석한다. ML 모델 없이 문서당 0.1초로 빠르지만 Markdown 구조를 만들지 않아 READoc 벤치마크에서는 50.7%를 기록했다."
summary: "LiteParse는 PDF 텍스트를 좌표대로 공백 배치하는 TypeScript 파서다. v1.3.0은 문서당 0.1초로 빠르지만 제목, 테이블, 수식을 구조화하지 않아 READoc Edit Similarity가 50.7%였다. 이후 v2.x에서 Markdown 출력이 추가됐다."
published: 2026-03-26
modified: 2026-12-25
---
LiteParse는 PDF의 텍스트를 좌표에 맞춰 공백으로 배치해 주는 TypeScript 파서다. ML 모델 없이 문서당 0.1초에 끝나므로 전문 검색 색인이나 1차 텍스트 추출에 맞는다. v1.3.0은 제목, 테이블, 수식을 Markdown으로 구조화하지 않으므로 문서 구조가 필요한 RAG에는 [[2026-03-25-PyMuPDF4LLM-PDF-파서-분석|PyMuPDF4LLM]]이나 [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU]]가 낫다.

> 이 글의 분석과 측정은 v1.3.0 기준이다. 2026년 12월 기준 [v2.x](https://github.com/run-llama/liteparse)는 코어를 Rust로 바꾸고 제목, 테이블, 이미지, 링크를 담은 Markdown 출력을 추가했다. 새 버전을 검토한다면 아래의 구조화 한계와 50.7% 점수는 다시 측정해야 한다.

## 적합한 용도

| 사용처 | 적합도 | 이유 |
|---|---|---|
| 대량 텍스트 추출 (전처리) | 매우 적합 | 측정한 파서 중 가장 빠름 |
| TypeScript/Node.js 프로젝트 | 매우 적합 | Python 의존성 없음 |
| 전문 검색 색인 | 적합 | 텍스트 내용만 필요 |
| RAG 전처리 (빠른 색인) | 보통 | 구조 정보 손실 |
| 학술 논문 파싱 | 제한적 | 수식, 테이블 구조화 불가 |
| 구조화된 문서 분석 | 부적합 | Markdown 구조 없음 |

## 기본 정보

| 항목 | 내용 |
|---|---|
| 개발사 | LlamaIndex (Run-Llama) |
| GitHub | [run-llama/liteparse](https://github.com/run-llama/liteparse) |
| npm | [@llamaindex/liteparse](https://www.npmjs.com/package/@llamaindex/liteparse) |
| 분석 버전 | v1.3.0 (2026-03-25) |
| 라이선스 | Apache 2.0 (Python wrapper는 MIT) |
| 런타임 | Node.js (TypeScript) |
| GPU | 불필요 |
| ML 모델 | 레이아웃 모델 없음. PDF.js + Tesseract.js |

### LlamaParse와의 관계

LlamaIndex는 LiteParse를 상용 서비스 LlamaParse의 핵심 처리 로직을 [오픈소스로 공개한 것](https://www.llamaindex.ai/blog/liteparse-local-document-parsing-for-ai-agents)이라고 소개한다. 두 제품은 용도가 다르다.

| | LlamaParse | LiteParse |
|---|---|---|
| 유형 | 클라우드 API (유료) | 로컬 오픈소스 (무료) |
| 처리 방식 | 서버 ML 모델 | 좌표 기반 |
| 라이선스 | 독점 | Apache 2.0 |
| 오프라인 실행 | 불가 | 가능 |
| 복잡한 표, 스캔, 손글씨 | 대상 | [공식 문서도 LlamaParse를 권장](https://github.com/run-llama/liteparse/tree/v1.3.0) |

LiteParse로 전체를 빠르게 처리하고 복잡한 문서만 LlamaParse로 보내는 조합도 가능하다.

## 구조: 텍스트 좌표를 공간 그리드에 배치

```mermaid
flowchart TB
    A["PDF<br/>(다른 형식은 PDF로 변환)"] --> B["PDF.js로 텍스트와<br/>좌표 추출"]
    B --> C["이미지 속 글자는<br/>Tesseract.js OCR"]
    C --> D["공간 그리드에 배치"]
    D --> E["텍스트 또는<br/>JSON(바운딩 박스)"]
```

일반적인 ML 파서는 페이지를 이미지로 렌더링하고 모델로 구조를 찾는다. LiteParse는 PDF 내부의 텍스트 좌표를 읽어 원래 위치에 가깝게 공백으로 배치한다. 빠른 대신 텍스트의 역할을 판별하지 않는다. 글자가 커도 제목으로 표시하지 않고, 표의 셀 경계도 출력하지 않는다. 다단 칼럼이나 사이드바가 있으면 읽기 순서가 어긋날 수 있다.

## 설치 및 사용법

```bash
npm install @llamaindex/liteparse

# CLI
npx lit parse document.pdf
```

### JavaScript/TypeScript API

아래는 용도별 예시를 모은 것이며, 한 파일에 그대로 붙이면 변수 선언이 겹친다.

```typescript
import { LiteParse } from "@llamaindex/liteparse";

// 기본 사용
const parser = new LiteParse();
const result = await parser.parse("document.pdf");
console.log(result.text);

// Buffer 입력
const buffer = fs.readFileSync("document.pdf");
const result = await parser.parse(buffer);

// JSON 출력 (바운딩 박스 포함)
const parser = new LiteParse({ outputFormat: "json", dpi: 300 });
const result = await parser.parse("document.pdf");
for (const page of result.json.pages) {
  console.log(`Page ${page.page}: ${page.boundingBoxes.length} boxes`);
}

// OCR 활성화
const parser = new LiteParse({
  ocrEnabled: true,
  ocrLanguage: "eng",
});

// HTTP OCR 서버 사용
const parser = new LiteParse({
  ocrServerUrl: "http://localhost:8828/ocr",
});
```

### 주요 설정

| 파라미터 | 기본값 | 설명 |
|---|---|---|
| `outputFormat` | `"json"` | 출력 형식 (text, json). CLI 기본값은 text |
| `ocrEnabled` | `true` | OCR 활성화 |
| `ocrLanguage` | `"en"` | OCR 언어 |
| `ocrServerUrl` | - | 외부 OCR 서버 URL |
| `dpi` | 150 | 렌더링 해상도 |

## 파싱 결과 예시 (Attention Is All You Need)

다른 파서의 같은 부분은 [[2026-03-26-PDF-파서-5종-비교-분석|5종 비교 글]]에서 볼 수 있다. 이미지 추출 기능은 없다.

### 제목: 표시 없음

![원본 PDF 1페이지](https://i.imgur.com/yGlyfRM.png)

```
Attention Is All You Need
Abstract
3 Model Architecture
3.1 Encoder and Decoder Stacks
```

### 테이블: 공백으로 열 정렬

![원본 Table 1](https://i.imgur.com/6G5zOeN.png)

```
 Layer Type                Complexity per Layer  Sequential  Maximum Path Length
                                                 Operations
 Self-Attention                 O(n2 · d)           O(1)             O(1)
 Recurrent                      O(n · d2)           O(n)             O(n)
 Convolutional        O(k · n · d2)                 O(1)          O(logk(n))
 Self-Attention (restricted)  O(r · n · d)          O(1)            O(n/r)
```

사람이 고정폭 글꼴로 보거나 LLM에 그대로 넣으면 열 관계를 알아볼 수 있다. 코드로 셀을 꺼내려면 공백 위치를 해석해야 한다.

### 수식: 줄이 어긋난 텍스트

![원본 수식](https://i.imgur.com/1u67v7H.png)

```
    √dk )V                                                             (1)
                         Attention(Q, K, V ) = softmax( QK T
```

분수의 분모가 위로 올라가 읽는 순서가 바뀌었다. 수식을 검색하거나 재사용하기 어렵다.

## READoc 벤치마크 결과

READoc arXiv 논문 92편을 LiteParse v1.3.0, Node.js v24.14.0으로 처리했다.

| 메트릭 | 값 |
|---|---|
| Edit Similarity | 50.7% |
| 처리 시간 | 9.4초 (92문서) |
| 문서당 평균 | 0.10초 |
| 처리 성공 | 92/92 |

| 파서 | Edit Similarity | 속도 (문서당) | MinerU 대비 속도 |
|---|---|---|---|
| MinerU 2.7.6 (MPS) | 77.2% | 69초 | 1배 |
| Docling 2.81.0 | 74.3% | 3.4초 | 20배 |
| PyMuPDF4LLM 1.27.2.2 | 73.4% | 1.9초 | 36배 |
| **LiteParse 1.3.0** | 50.7% | 0.1초 | 690배 |

### 점수가 낮은 이유

정답이 Markdown이기 때문이다. LiteParse 출력에는 `#`, `_`, `**`, `$$` 같은 구문이 없고 공백 배치가 추가되어, 글자를 정확히 읽어도 편집 거리가 커진다.

LiteParse 출력:

```
Math That Matters:
Enhancing Academic Mathematics' Impact on Society
Plenary address to 2019 ICAPTA Conference, Abuja Nigeria
Christopher Thron
```

정답 Markdown:

```markdown
# Math That Matters: Enhancing Academic Mathematics' Impact on Society
_Plenary address to 2019 ICAPTA Conference, Abuja Nigeria_

Christopher Thron
```

따라서 50.7%를 텍스트 인식 정확도로 읽으면 안 된다. 검색 색인처럼 구문이 필요 없는 용도라면 공백과 Markdown 기호를 지운 뒤 비교해야 실제 차이를 알 수 있고, 그 값은 측정하지 않았다.

## 참고

- [LiteParse GitHub](https://github.com/run-llama/liteparse)
- [LiteParse npm](https://www.npmjs.com/package/@llamaindex/liteparse)
- [LlamaIndex 블로그 - LiteParse 소개](https://www.llamaindex.ai/blog/liteparse-local-document-parsing-for-ai-agents)
- [[2026-03-25-PyMuPDF4LLM-PDF-파서-분석]] - PyMuPDF4LLM 분석
- [[2026-03-23-MinerU-2x-파이프라인-분석]] - MinerU 2.x 분석
