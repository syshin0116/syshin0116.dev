---
title: MinerU - 고품질 PDF 변환 및 데이터 추출 도구
date: 2025-04-03
tags:
- pdf-converter
- pdf-parser
- data-extraction
- markdown
- ocr
- AI
- PDF
- rag
- document-ai
- layout-analysis
draft: false
enableToc: true
description: PDF를 Markdown과 JSON으로 변환하는 오픈소스 도구 MinerU 1.x의 구성 모델, 사용법, 한국어 논문 변환 결과와 한계를 정리한다.
summary: "MinerU는 PDF의 레이아웃, 표, 수식, 이미지를 인식해 Markdown과 JSON으로 변환하는 오픈소스 도구다. 이 글은 `magic-pdf` 패키지로 배포되던 1.x를 다룬다. 표는 HTML로, 수식은 LaTeX로 변환하고 CPU, GPU, NPU, MPS에서 동작한다. 헤딩 레벨을 구분하지 못하며, 1.x의 라이선스는 AGPL-3.0이다."
published: 2025-04-03
modified: 2026-12-25
---
## MinerU 소개

MinerU는 OpenDataLab이 개발한 오픈소스 도구로, PDF의 레이아웃, 표, 수식, 이미지를 인식해 Markdown과 JSON으로 변환한다. RAG(Retrieval-Augmented Generation) 시스템에 쓸 PDF 파서를 찾다가 발견했는데, 내가 찾던 대부분의 조건을 충족했다. 표는 HTML로, 수식은 LaTeX로 남아 결과를 그대로 활용하기 좋았고, 헤딩 레벨을 구분하지 못하는 점과 AGPL-3.0 라이선스는 걸림돌이었다.

이 글은 2025년 4월에 `magic-pdf`라는 패키지명으로 배포되던 1.x를 써 보고 정리한 것이다. 패키지명과 CLI가 바뀐 2.x의 내부 구조와 성능은 [[2026-03-23-MinerU-2x-파이프라인-분석|MinerU 2.x 파이프라인 분석]]에서 다룬다.

> [!info] 2026년 12월 기준
>
> 1.x는 1.3.12를 끝으로 `mineru` 패키지로 대체됐다. 아래 설치 명령과 코드는 1.x 전용이므로 새로 설치한다면 [MinerU 공식 저장소](https://github.com/opendatalab/MinerU)의 안내를 따른다. 라이선스도 [3.1.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.0-released)부터 Apache 2.0에 추가 조건을 붙인 [MinerU Open Source License](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md)로 바뀌었다.

[[RAG용 PDF Loader 비교]]에서 다룬 로더들은 PDF에 들어 있는 텍스트를 꺼내는 데 초점을 둔다. MinerU는 페이지의 레이아웃을 먼저 분석하므로 문서 구조가 필요한 경우에 더 적합하다.

## 구성 모델

핵심 엔진은 같은 조직의 [PDF-Extract-Kit](https://github.com/opendatalab/PDF-Extract-Kit)이다. 아래는 이 저장소가 제공하는 작업별 모델이다.

| 작업 | 하는 일 | 모델 |
|---|---|---|
| 레이아웃 감지 | 이미지, 표, 텍스트, 제목, 수식 영역 찾기 | `DocLayout-YOLO_ft`, `YOLO-v10_ft`, `LayoutLMv3_ft` |
| 수식 감지 | 인라인 수식과 블록 수식의 위치 찾기 | `YOLOv8_ft` |
| 수식 인식 | 수식 이미지를 LaTeX로 변환 | `UniMERNet` |
| OCR | 이미지에서 텍스트의 위치와 내용 추출 | `PaddleOCR` |
| 표 인식 | 표 이미지를 LaTeX/HTML/Markdown으로 변환 | `PaddleOCR+TableMaster`, `StructEqTable` |
| 읽기 순서 | 떨어진 텍스트 문단을 정렬하고 연결 | Coming Soon |

MinerU가 이 목록을 그대로 쓰지는 않는다. [1.3.0](https://github.com/opendatalab/MinerU/tree/magic_pdf-1.3.0-released)의 기본 설정은 레이아웃에 DocLayout-YOLO, 표에 RapidTable을 쓰고, 읽기 순서는 layoutreader로 정한다.

1.x가 사용하는 주요 라이브러리는 다음과 같다.

- [DocLayout-YOLO](https://github.com/opendatalab/DocLayout-YOLO): 레이아웃 감지. 2024년 10월 17일 PDF-Extract-Kit에 통합됐다.
- [StructEqTable](https://github.com/UniModal4Reasoning/StructEqTable-Deploy), [RapidTable](https://github.com/RapidAI/RapidTable): 표 인식. 2024년 10월 22일 통합된 StructTable-InternVL2-1B는 LaTeX, HTML, Markdown 출력을 지원하고 중국어 인식 정확도를 높였다.
- [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR): 텍스트 인식
- [PyMuPDF](https://github.com/pymupdf/PyMuPDF), [pdfminer.six](https://github.com/pdfminer/pdfminer.six): PDF 처리와 기본 파싱
- [layoutreader](https://github.com/ppaanngggg/layoutreader): 읽기 순서 정렬
- [fast-langdetect](https://github.com/LlmKira/fast-langdetect): 언어 감지

## 요소별 처리 방식

| 요소 | 처리 결과 |
|---|---|
| 표 | HTML로 변환해 Markdown에서도 병합 셀 유지 |
| 수식 | LaTeX로 변환. 영어와 중국어 문서의 수식을 감지하고, UniMERNet이 긴 수식, 손글씨 수식, 노이즈가 있는 스크린샷 수식까지 처리 |
| 이미지 | 별도 폴더에 저장하고 Markdown에서 링크로 참조 |
| 헤딩 | 제목과 소제목을 인식하지만 레벨은 구분하지 않음 |
| 페이지 번호, 헤더/푸터 | 자동 제거 |

레이아웃 모델은 논문, 교과서, 연구 보고서, 재무 보고서로 학습됐고, PDF-Extract-Kit 개발팀은 흐림이나 워터마크가 있는 문서에서도 안정적으로 동작한다고 설명한다.

CPU만으로도 동작하고 CUDA GPU, Ascend NPU, Apple Silicon의 MPS 가속을 지원한다.

## 설치와 사용

### 설치 (CPU 모드)

```bash
# 가상환경 생성 및 활성화
conda create -n mineru python=3.10
conda activate mineru

# MinerU 설치
pip install -U "magic-pdf[full]" --extra-index-url https://wheels.myhloli.com
```

모델 파일은 따로 내려받아야 한다. [모델 다운로드 안내](https://github.com/opendatalab/MinerU/blob/magic_pdf-1.3.0-released/docs/how_to_download_models_en.md)의 스크립트를 실행하면 모델과 함께 사용자 디렉터리에 설정 파일 `magic-pdf.json`이 만들어진다.

### 명령줄

```bash
# PDF를 Markdown으로 변환 (-m: auto, ocr, txt)
magic-pdf -p input.pdf -o output_folder -m auto
```

표와 수식 인식은 명령줄 옵션이 없고 `magic-pdf.json`에서 켜고 끈다. 둘 다 기본으로 켜져 있다.

```json
{
  "device-mode": "cpu",
  "formula-config": { "enable": true },
  "table-config": { "enable": true }
}
```

위 예시는 바꿀 항목만 옮긴 것이다. 자동으로 만들어진 파일에서 같은 키의 값을 고치면 된다. Apple Silicon에서 GPU를 쓰려면 `device-mode`를 `mps`로 바꾼다.

### Python API

1.3.0 저장소의 [`demo.py`](https://github.com/opendatalab/MinerU/blob/magic_pdf-1.3.0-released/demo/demo.py)를 줄인 예다. 문서를 OCR로 처리할지 먼저 판별한 뒤 그에 맞는 파이프라인을 호출한다.

```python
import os

from magic_pdf.config.enums import SupportedPdfParseMethod
from magic_pdf.data.data_reader_writer import FileBasedDataReader, FileBasedDataWriter
from magic_pdf.data.dataset import PymuDocDataset
from magic_pdf.model.doc_analyze_by_custom_model import doc_analyze

os.makedirs("output/images", exist_ok=True)
image_writer = FileBasedDataWriter("output/images")
md_writer = FileBasedDataWriter("output")

ds = PymuDocDataset(FileBasedDataReader("").read("input.pdf"))

if ds.classify() == SupportedPdfParseMethod.OCR:
    result = ds.apply(doc_analyze, ocr=True).pipe_ocr_mode(image_writer)
else:
    result = ds.apply(doc_analyze, ocr=False).pipe_txt_mode(image_writer)

result.dump_md(md_writer, "input.md", "images")
```

## 실제 사용 후기

표, 수식, 그래프가 섞인 한국어 논문을 변환해 봤다.

원본 PDF:

![테스트 해본 원본 PDF 파일](https://i.imgur.com/8pefD1X.png)

변환된 Markdown 소스:

![표가 HTML로, 수식이 LaTeX로 들어간 Markdown 소스](https://i.imgur.com/qKrSCPS.png)

Markdown을 렌더링한 화면:

![그래프, 수식, 표가 표시된 Markdown 미리보기](https://i.imgur.com/WkY3Iqp.png)

병합 셀이 있는 표가 HTML로 옮겨졌고, 수식은 LaTeX로 변환됐으며, 이미지는 별도 폴더에 저장되어 링크로 연결됐다. 헤더와 푸터 같은 불필요한 요소도 자동으로 제거됐다.

개선이 필요한 부분도 있다.

- 헤딩을 인식하지만 모든 레벨을 동일하게 처리한다. 화면에서도 `3. 기존 가중값 모델`과 그 하위인 `3.1`이 모두 `#`로 나온다.
- 한글 본문에는 빠지거나 섞인 글자가 있다. 화면의 `나Table 1`, `높.2GNSS필요성을`처럼 문장이 끊긴 곳은 검색과 답변 품질을 떨어뜨릴 수 있으므로 한국어 문서는 원본과 대조해야 한다.
- AGPL-3.0이라 서비스에 포함하려면 라이선스 조건을 검토해야 한다.

종합하면 당시 사용할 수 있던 PDF 변환 도구 중에서 MinerU의 성능이 가장 뛰어났고, 학술 논문이나 기술 문서 처리에 특히 유용했다. 여러 파서를 같은 조건에서 측정한 결과는 [[PDF 파서 비교 분석 시리즈]]에 있다.

## 알려진 한계

1.3.0 [README](https://github.com/opendatalab/MinerU/blob/magic_pdf-1.3.0-released/README.md#known-issues)가 밝힌 한계는 다음과 같다.

- 극도로 복잡한 레이아웃에서 읽기 순서가 부정확할 수 있음
- 세로 텍스트 미지원
- 레이아웃 모델이 코드 블록을 지원하지 않음
- 만화책, 예술 앨범, 초등학교 교과서 등의 특수 형태 문서 처리 어려움
- 복잡한 표에서 행/열 인식 오류 가능성
- 일부 언어의 OCR 인식 부정확 가능성

## AGPL-3.0 라이선스

1.x가 AGPL-3.0인 이유는 YOLO 코드와 PyMuPDF를 사용하기 때문이다. 두 의존성의 라이선스 요구사항에 맞춰 저장소 전체가 AGPL-3.0을 채택했다.

[AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.html)은 배포하지 않고 실행만 하는 사용에는 조건을 붙이지 않으므로, 수정하지 않고 개인 연구나 내부 문서 처리에 쓰는 데는 부담이 적다. 수정한 버전을 네트워크로 제공하면 이용자에게 소스를 공개해야 하므로 상업 서비스에 통합할 때는 조건을 주의 깊게 검토해야 한다.

개발팀은 당시 PyMuPDF를 더 유연한 라이선스의 라이브러리로 대체하겠다고 밝혔다. PyMuPDF는 2.0에서, 남은 YOLO 계열 모델은 [3.0.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.0-released)에서 제거됐다.

## 관련 도구

OpenDataLab은 [MinerU](https://github.com/opendatalab/MinerU) 외에 다음 도구도 제공한다. 두 라이브러리 모두 Apache-2.0 라이선스다.

- [magic-html](https://github.com/opendatalab/magic-html): 일반 웹페이지, 포럼, 위챗 문서의 HTML에서 주요 콘텐츠를 추출한다.
- [magic-doc](https://github.com/opendatalab/magic-doc): PPT, PPTX, DOC, DOCX, PDF를 Markdown으로 변환한다. 저장소가 AMD EPYC 7742와 NVIDIA A100에서 측정해 공개한 속도는 디지털 PDF 초당 347페이지, OCR이 필요한 PDF 초당 2.7페이지, DOCX 초당 1482페이지다.

설치 없이 써 보려면 [데스크톱 앱](https://mineru.net/client?source=github)이 있다. PDF, Word, PPT 파일이나 URL을 올리면 결과가 로컬 폴더에 저장된다.

![파일 업로드 영역과 변환 완료 목록이 보이는 MinerU 데스크톱 앱](https://i.imgur.com/nEztY0h.png)
