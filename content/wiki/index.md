# Wiki Index

## All pages

| Page | Summary | Status | Tags | Sources | Updated |
|------|---------|------|------|---------|---------|
| [[agent-memory]] | 에이전트 메모리는 지난 대화와 사실을 저장해 다음 작업에 쓰는 방법이다. 최근 비교 실험에서는 원문을 두고 검색하는 방식이 메모리 구조와 맞먹거나 앞서기도 했다. 원문을 남기고, 다시 찾은 내용만 정리하고, 바뀐 사실은 대체 표시로 관리하는 순서를 권한다. | seedling | AI, agent, memory, mem0, knowledge-graph, retrieval, knowledge-management | 1 | 2026-12-26 |
| [[agent-session-manager]] | 에이전트 세션 관리 도구는 Claude Code나 Codex를 여러 개 띄워 두고 어느 쪽이 입력을 기다리는지 보여 준다. 앱을 꺼도 세션이 남는지, 서버가 죽어도 에이전트가 계속 도는지, 상태를 화면에서 추측하는지 훅으로 받는지에 따라 도구마다 구조가 다르다. | seedling | AI, AI-Agent, Claude-Code, Codex, architecture, comparison | 1 | 2026-12-29 |
| [[agentic-decision-workflow]] | Agentic decision workflow는 에이전트가 GitHub issue, 리서치, ADR, PR, 리뷰 댓글 반영을 자동화하되 사람은 되돌리기 어려운 선택과 trade-off 승인에 집중하는 운영 패턴이다. 실행 기록은 issue/PR에, 결정의 이유는 append-only ADR에, 현재 팀 지식은 mutable wiki에 남기는 3층 구조가 핵심이다. | budding | AI, agent, GitHub, ADR, decision-making, knowledge-base, automation, workflow, human-in-the-loop | 11 | 2026-11-15 |
| [[ai-기초개념]] | AI 접근 방식은 규칙 기반 기호주의(Symbolism)와 뉴럴 네트워크 기반 연결주의(Connectionism)로 나뉜다. 기호주의는 1980년대 쇠락했고, 연결주의(퍼셉트론 → 딥러닝)가 현재 주류다. 데이터 분석 프로세스 표준인 CRISP-DM도 함께 정리한다. | seedling | AI, machine-learning, deep-learning, symbolism, connectionism, neural-network, crisp-dm, Data-Science | 2 | 2026-11-15 |
| [[blog-seo]] | 블로그를 검색 엔진에 노출시키기 위한 단계별 가이드다. Google Search Console 등록(HTML 파일/메타 태그/Google Analytics 세 가지 소유권 확인 방법), sitemap 제출, robots.txt 설정을 다루며, Quartz 기반 블로그에서의 구체적인 설정 방법을 포함한다. | seedling | SEO, Google Search Console, sitemap, blog, Quartz, frontend, Search | 1 | 2026-12-25 |
| [[cli-ux-design]] | CLI 도구의 사용성은 기능 추가가 아니라 출력 계약과 동작 규칙의 설계 문제다. TTY 감지로 사람과 기계의 출력 기본값 충돌을 해결하고, 출력 스키마를 API 계약처럼 안정적으로 유지하고, 명령의 의미에 따라 exit code를 분리하면 인간과 에이전트 모두가 예측 가능하게 사용할 수 있는 도구가 된다. | seedling | CLI, Rust, Backend, agent, ux, API-Design, unix, Pattern | 1 | 2026-11-15 |
| [[clidex]] | Clidex는 AI 에이전트와 인간 모두를 위한 CLI 도구 발견(discovery) 도구로, Rust로 구현된 BM25 기반 검색 엔진을 갖는다. 5,277개 도구 인덱스를 대상으로 퍼지 매칭, 동의어 확장, edit distance 오타 교정을 지원하며, TTY 감지 기반 출력 형식 자동 전환으로 사람과 에이전트가 동일 명령을 공유할 수 있다. | seedling | CLI, Rust, AI, agent, BM25, Search, fuzzy-search, edit-distance, Testing | 2 | 2026-11-15 |
| [[cursor-project-rules]] | Cursor의 Project Rules 시스템은 .cursor/rules/ 디렉터리에 YAML frontmatter가 붙은 `.mdc` 파일로 파일 패턴별 AI 동작 규칙을 정의한다. 구버전 .cursorrules 파일보다 유연하고 버전 관리가 가능하며, 팀 코딩 컨벤션 표준화에 효과적이다. | seedling | Cursor, AI, coding-assistant, project-rules, configuration, agent, Pattern | 1 | 2026-12-25 |
| [[docker]] | Docker는 OS 커널을 공유하는 앱 수준 가상화 기술이다. VM(수 GB, 하이퍼바이저)과 달리 컨테이너는 수십 MB로 가볍고 빠르다. Docker Compose로 멀티 컨테이너를 실행하며, 컨테이너 간 통신 시 localhost 대신 서비스 이름을 호스트로 사용한다. | budding | docker, container, devops, virtualization, Backend, docker-compose, Infrastructure | 3 | 2026-12-26 |
| [[durable-agent-runtime]] | Durable 에이전트 런타임은 진행 상태를 저장해 프로세스가 죽어도 이어 가게 한다. 도구 실행 중에 죽었을 때 LangGraph와 Aegra는 도구를 다시 부르고, pi-durable은 기본으로 다시 부르지 않고 모델에 알린다. 어느 쪽이든 외부에 영향을 주는 도구에는 중복 방지가 필요하다. | seedling | AI, agent, langgraph, durability, Backend, comparison | 1 | 2026-12-26 |
| [[git-basics]] | Git은 Linus Torvalds가 2005년 개발한 분산형 버전 관리 시스템(DVCS)이다. GitHub는 Git 저장소를 클라우드에서 호스팅하는 서비스다. 핵심 명령어(add, commit, push, branch, merge, rebase)와 브랜치 전략을 정리한다. | seedling | git, GitHub, version-control, devops, CLI, Backend | 1 | 2026-12-26 |
| [[github-actions-gcp-cicd]] | GitHub Actions로 코드 push 시 Docker 이미지를 빌드해 Docker Hub에 올리고, SSH로 GCP Compute Engine에 접속해 컨테이너를 재배포하는 CI/CD 파이프라인 패턴이다. GitHub Secrets로 민감 정보를 관리하며, 비용 없이 소규모 프로젝트에 적용 가능하다. | seedling | github-actions, cicd, gcp, docker, devops, automation, cloud, Backend | 2 | 2026-12-25 |
| [[langflow]] | LangFlow는 드래그 앤 드롭으로 AI 워크플로우를 구성하는 MIT 라이선스 오픈소스 도구다(68.5k GitHub stars). LangChain 기반으로 RAG, 에이전트, 멀티에이전트 시스템을 시각적으로 설계하고 API로 배포할 수 있으나, 실제로는 low-code 수준의 학습 곡선이 존재한다. | seedling | AI, llm, workflow, no-code, low-code, open-source, python, rag, agent, Pipeline | 1 | 2026-12-25 |
| [[llm-text-to-sql]] | LLM 기반 Text-to-SQL 시스템을 프로덕션에서 안정적으로 운영하려면 프롬프트 튜닝보다 DB 스키마 품질이 결정적 요소다. 동적 스키마 조회, COMMENT 기반 zero-shot, AST 검증 기반 보안 레이어, 에이전트 위임 방식 self-correction을 조합하면 OLTP 수준 질의에서 높은 정확도를 달성할 수 있다. | seedling | text-to-sql, llm, AI, agent, PostgreSQL, prompt-engineering, evaluation, security | 1 | 2026-12-23 |
| [[llm-wiki]] | LLM Wiki는 원문을 매번 검색해 답하는 RAG 대신, LLM이 raw 소스를 읽어 지속적으로 갱신되는 Markdown 위키를 컴파일·유지하는 패턴이다. 이 블로그는 이미 원본 글(content/AI, Tools 등)과 정제 레이어(content/wiki)를 분리하고 있으므로, raw→wiki ingest, index/log, lint, wikilink 검증, 자동 PR 루틴을 붙이면 개인 블로그를 누적 지식베이스로 발전시킬 수 있다. | budding | llm, AI, knowledge-base, PKM, markdown, agent, rag, obsidian, automation | 7 | 2026-12-26 |
| [[mac-dev-setup]] | 새 맥북을 받을 때 설치할 필수 도구 목록이다. Homebrew를 기반으로 Raycast, uv(Python), fnm(Node.js), Bun, Docker Desktop을 설치하고, App Store → Homebrew → 공식 웹사이트 순서로 설치를 진행한다. | seedling | mac, setup, Homebrew, devtools, productivity, python, nodejs, docker | 1 | 2026-12-25 |
| [[misen]] | misen(mise en place)은 AI 워크플로우의 반복 작업을 Block(dict→dict) 단일 인터페이스로 정의하고 연산자로 조합해 어떤 플랫폼에서든 재사용할 수 있게 하는 Python 라이브러리다. 조합의 결과도 Block이므로 중첩이 자유롭고(닫힘 성질), 플랫폼 어댑터가 LangGraph, MCP, FastAPI 변환을 담당한다. | seedling | python, AI, llm, Pipeline, workflow, open-source, library, agent, operator | 1 | 2026-12-25 |
| [[moonlight-ai]] | Moonlight는 학술 논문 PDF에 AI를 붙여주는 크롬 확장 프로그램이다. 3줄 요약, 자동 하이라이트(기여점/방법론/결과), 드래그 설명, 스마트 인용, Scholar Deep Search(RAG 기반 관련 논문 추천) 기능을 제공하며, 한국 AI 회사 Corca가 개발했다. | seedling | AI, research, paper-reading, chrome-extension, rag, llm, productivity | 1 | 2026-12-25 |
| [[object-detection]] | 객체 탐지는 Region Proposal → Feature Extraction → NMS 세 단계 파이프라인으로 구성된다. R-CNN에서 시작해 Fast R-CNN, Faster R-CNN(RPN), SSD, YOLO로 발전하며 속도와 정확도를 개선했다. 성능 지표는 mAP(클래스별 AP의 평균)를 사용한다. | budding | object-detection, deep-learning, computer-vision, AI, cnn, rcnn, yolo, ssd, python | 4 | 2026-12-26 |
| [[obsidian-notion-sync]] | Obsidian은 개인 지식 관리에, Notion은 협업에 각각 강점이 있다. 두 도구 모두 Markdown 기반이므로 'Share to Notion' 플러그인과 Notion API Integration을 사용해 Obsidian 노트를 버튼 한 번으로 Notion 데이터베이스에 올릴 수 있다. 저장할 때마다 동기화되는 방식은 아니다. | seedling | obsidian, notion, automation, PKM, markdown, workflow, productivity | 1 | 2026-12-26 |
| [[quartz-publishing]] | Quartz는 Obsidian 마크다운 노트를 정적 웹사이트로 변환해 GitHub Pages에 배포하는 오픈소스 SSG다. jackyzha0/quartz를 클론하고, GitHub Actions 워크플로우로 자동 배포를 설정하며, 커스텀 도메인 연결도 지원한다. | seedling | obsidian, Quartz, github-pages, blog, publishing, ssg, markdown | 1 | 2026-12-25 |
| [[rag]] | 이 블로그의 RAG 글 19편을 엮은 주제 허브다. 2024년 LangChain 체인과 에이전트로 RAG를 구현하던 데서 출발해, 세미나에서 검색과 평가의 어려움을 배우고, Modular RAG와 블로그 검색 실험으로 검색 모듈을 바꿔 끼우며 비교하는 쪽으로 옮겨 갔다. 2026년에는 질문할 때 종합하는 RAG 대신 자료가 들어올 때 종합해 두는 위키를 고르는 경우가 생겼다. | budding | rag, AI, langchain, Vector-Database, Hybrid-Search, knowledge-graph, evaluation, LLM-Wiki, comparison | 19 | 2026-12-26 |
| [[second-brain-rag]] | Second Brain(개인 지식 데이터베이스)에 RAG를 적용하면 문맥으로 노트를 찾고 자기 노트를 근거로 답을 만들 수 있을 것이라는, 구현 전 단계의 아이디어다. 지식이 충분히 축적되면 개인 경험을 가진 Multi-Agent 구현도 기대한다. | seedling | second-brain, rag, llm, PKM, AI, agent, retrieval | 1 | 2026-12-26 |
| [[sql-relational-db]] | 관계형 DB는 1970년 Edgar Codd가 제안한 테이블 기반 데이터 모델로 현재 가장 널리 사용된다. 계층형 DB와 달리 복잡한 관계를 지원하며 데이터 독립성을 보장한다. MySQL 설치 및 기본 사용법도 포함한다. | seedling | sql, database, relational-db, mysql, data, Backend, Data-Science | 1 | 2026-12-26 |
| [[sse-실시간-갱신]] | 폴링을 SSE로 바꾸면 알림은 빨라지지만 다음 조회 때 저절로 복구되던 성질을 잃는다. 죽은 연결 감지, 구독 뒤 목록 재조회, 놓친 알림 재전송, 폴링 폴백을 직접 만들어야 한다. Redis에서는 Pub/Sub, Pub/Sub과 List, Streams 중 복구해야 하는 범위에 맞춰 고른다. | seedling | Backend, sse, redis, realtime, polling, Pattern | 1 | 2026-12-26 |
| [[static-site-generators]] | GitHub Pages 배포용 SSG 중 Jekyll(Ruby), Hugo(Go), Hexo(Node.js), Gatsby(React)를 비교한 가이드다. Jekyll은 GitHub Pages와 통합하기 쉽고, Hugo는 빌드가 매우 빠르며 대규모 사이트에 적합하다. Hyde 테마 기반 Jekyll 포트폴리오 블로그 설정 방법도 포함한다. | budding | ssg, blog, jekyll, hugo, gatsby, frontend, github-pages, comparison | 4 | 2026-12-26 |
| [[tech-intelligence-radar]] | Tech intelligence radar는 지식 위키 그 자체가 아니라 사용자에게 제공할 외부 정보 소스/인텔리전스 피드다. 새로 뜨는 레포와 기존 watchlist 레포의 release note, changelog, commit, issue/PR, 문서 변화를 추적해 digest와 action queue로 제공하고, 필요할 때만 검증된 insight를 지식 위키로 승격한다. | budding | GitHub, open-source, changelog, research, automation, monitoring, PKM, workflow, AI, trend-tracking | 10 | 2026-12-23 |
| [[transformer-architecture]] | Transformer는 RNN의 기울기 소실과 고정 크기 컨텍스트 벡터 문제를 Attention 메커니즘으로 해결한 아키텍처다. Q-K-V Attention으로 입력 시퀀스 전체에서 중요 정보를 동적으로 가중하며, Positional Encoding으로 위치 정보를 보완한다. 학습 시 Teacher Forcing을 사용해 수렴 속도를 높인다. | seedling | transformer, attention, nlp, deep-learning, AI, seq2seq, python, tensorflow | 2 | 2026-12-26 |
| [[ubuntu-server-setup]] | Ubuntu 서버를 새로 받을 때 필수 패키지를 한 번에 설치하는 bash 스크립트다. build-essential, git, curl, tmux 등 기본 도구와 함께 Python용 uv, Docker CE(공식 레포지토리 경유)를 설치하고 사용자를 docker 그룹에 추가한다. | seedling | Ubuntu, server, devops, docker, bash, Infrastructure, setup, python | 1 | 2026-12-26 |
| [[vibe-coding]] | Vibe coding은 Andrej Karpathy가 명명한 개발 철학으로, LLM과 AI 에디터에 코드 생성을 완전히 위임하고 개발자는 의도와 방향에 집중하는 방식이다. Cursor + Composer 조합이 대표적 구현 도구이며, 프로토타입과 주말 프로젝트에 효과적이나 프로덕션 코드에서는 코드 이해 부재가 위험 요소다. | seedling | AI, coding-assistant, Cursor, productivity, llm, vibe-coding, agent, Pattern | 1 | 2026-12-25 |
| [[zettelkasten]] | Zettelkasten은 Niklas Luhmann이 널리 알린 개인 지식 관리 방법으로, 노트를 수집이 아닌 연결 중심으로 조직한다. 각 노트에 고정 주소를 부여하고 하이퍼텍스트 링크로 이어 '생각의 웹'을 형성하는 것이 핵심이며, 키워드는 저장 분류가 아닌 미래 검색 시점을 기준으로 선택한다. | seedling | zettelkasten, PKM, note-taking, second-brain, obsidian, productivity | 1 | 2026-12-26 |
| [[블로그-검색-실험]] | 280개 한국어+영어 혼용 블로그 포스트를 테스트베드로 6가지 검색 방법(Ripgrep, BM25, BM25+Kiwi, 벡터 검색, 메타데이터 필터, 하이브리드 퓨전)의 성능을 비교하는 실험 시리즈다. 교착어 한국어의 형태소 분석 필요성, 다국어 임베딩 모델 선택, 하이브리드 퓨전 전략이 핵심 변수다. | seedling | rag, AI, embeddings, BM25, Search, vector-search, Hybrid-Search, korean, Experiment, evaluation | 1 | 2026-12-23 |
| [[빅분기-실기]] | 빅데이터분석기사(빅분기) 실기는 1유형(데이터 조작), 2유형(머신러닝 파이프라인), 3유형(통계 검정·회귀)으로 구성된다. pandas 명령어, RandomForest 모델링, 가설검정 절차를 숙지하는 것이 핵심이며 Python 환경에서 시험이 진행된다. | budding | 빅분기, Data-Analysis, python, pandas, machine-learning, Statistics, certification, sklearn | 4 | 2026-11-15 |
| [[정보처리기사]] | 정보처리기사 1과목(소프트웨어 구축)과 3과목(운영체제)의 핵심 개념을 정리한다. SDLC, 개발 방법론(구조적/OOP/애자일), 비용 산정(LOC/COCOMO), UI 설계 원칙, 서버 아키텍처(WEB/WAS/DBMS/CDN), 운영체제 기초를 포함한다. | budding | 정보처리기사, software-engineering, certification, os, ui, Backend, sdlc | 7 | 2026-11-15 |

## Sources catalog

| Source | Wiki pages |
|--------|------------|
| content/AI/2025-10-13-pgvector-PostgreSQL-Vector-Database-Extension.md | [[rag]] |
| content/AI/2025-10-13-pgvector-vs-Qdrant-vs-Milvus-Performance-Comparison.md | [[rag]] |
| content/AI/2026-03-22-RAG-Anything-파헤치기.md | [[rag]] |
| content/AI/2026-04-04-블로그-검색-실험-1-실험설계.md | [[rag]], [[블로그-검색-실험]] |
| content/AI/2026-04-19-LLM-Text-to-SQL.md | [[llm-text-to-sql]] |
| content/AI/2026-05-17-LLM-Wiki와-ADR.md | [[rag]] |
| content/AI/2026-05-18-Tech-Intelligence-Radar.md | [[tech-intelligence-radar]] |
| content/AI/2026-10-05-RAG-대신-위키.md | [[rag]] |
| content/AI/2026-12-26-pi-durable과-LangGraph-Aegra-비교.md | [[durable-agent-runtime]] |
| content/AI/2026-12-26-개인과-팀의-지식을-쌓는-방법.md | [[agent-memory]], [[llm-wiki]] |
| content/AI/2026-12-29-에이전트-세션-관리-도구.md | [[agent-session-manager]] |
| content/AI/AX-Engineering/05-AI-ready-데이터의-오해와-준비-방법.md | [[rag]] |
| content/AI/Agent 사용 RAG+Tavily.md | [[rag]] |
| content/AI/Knowledge Graphs for RAG.md | [[rag]] |
| content/AI/LLM Chain Chatbot + RAG.md | [[rag]] |
| content/AI/RAG+Groq.md | [[rag]] |
| content/AI/RAG용 PDF Loader 비교.md | [[rag]] |
| content/Dev/2026-12-26-4초-폴링을-SSE와-Redis로-바꾸기.md | [[sse-실시간-갱신]] |
| content/Events/2024-03-05-RAG 우리가 절대 쉽게 결과물을 얻을 수 없는 이유 노트.md | [[rag]] |
| content/Events/2024-06-03-김동규 연구원님.md | [[rag]] |
| content/Events/2024-09-07-TeddyNote-Agentic RAG.md | [[rag]] |
| content/Projects/Blog-rag/00-Overview.md | [[rag]] |
| content/Projects/Blog-rag/01-Motivation.md | [[rag]] |
| content/Projects/Clidex/03-Search-Quality-Hardening.md | [[clidex]] |
| content/Projects/Clidex/04-CLI-UX-Design.md | [[cli-ux-design]], [[clidex]] |
| content/Projects/Modular-RAG/2024-10-20-Modular RAG 구조.md | [[rag]] |
| content/Projects/misen/2026-04-04-misen-overview.md | [[misen]] |
| content/Study/SeSAC/2023-11-17-딥러닝 영상처리.md | [[object-detection]] |
| content/Study/SeSAC/2023-11-20-딥러닝 영상처리2.md | [[object-detection]] |
| content/Study/SeSAC/2023-11-22-딥러닝 영상처리3.md | [[object-detection]] |
| content/Study/SeSAC/2023-11-23-딥러닝 영상처리4.md | [[object-detection]] |
| content/Study/SeSAC/2023-11-29-Transformers 강의 정리.md | [[transformer-architecture]] |
| content/Study/SeSAC/2023-11-30-Transformers 실습.md | [[transformer-architecture]] |
| content/Study/SeSAC/data-analysis/2023-07-18-SeSAC-데이터 분석 기초-1일차.md | [[ai-기초개념]] |
| content/Study/SeSAC/data-analysis/2023-07-20-SeSAC-SQL로 데이터베이스 다루기-1일차.md | [[sql-relational-db]] |
| content/Study/SeSAC/data-analysis/2023-07-28-SeSAC-인공지능.md | [[ai-기초개념]] |
| content/Study/빅분기/2023-09-22-빅분기.md | [[빅분기-실기]] |
| content/Study/빅분기/2023-11-27-빅분기-실기-1유형.md | [[빅분기-실기]] |
| content/Study/빅분기/2023-11-30-빅분기-실기-2유형.md | [[빅분기-실기]] |
| content/Study/빅분기/2023-12-02-빅분기-실기-3유형.md | [[빅분기-실기]] |
| content/Study/정보처리기사/2023-07-05-소프트웨어 개발 방법론.md | [[정보처리기사]] |
| content/Study/정보처리기사/2023-07-05-소프트웨어 공학.md | [[정보처리기사]] |
| content/Study/정보처리기사/2023-07-08-프로젝트 계획 및 분석.md | [[정보처리기사]] |
| content/Study/정보처리기사/2023-07-11-소프트웨어 설계.md | [[정보처리기사]] |
| content/Study/정보처리기사/2023-07-16-서버 프로그램 구현.md | [[정보처리기사]] |
| content/Study/정보처리기사/2023-07-16-화면 설계.md | [[정보처리기사]] |
| content/Study/정보처리기사/2023-07-21-정처기-3과목-운영체제.md | [[정보처리기사]] |
| content/Tools/2024-01-01-깃 블로그 생성.md | [[static-site-generators]] |
| content/Tools/2024-01-03-Git Blog SSG 비교.md | [[static-site-generators]] |
| content/Tools/2024-01-05-Hugo 블로그 생성 연습.md | [[static-site-generators]] |
| content/Tools/2024-03-09-Obsidian to Notion 자동화.md | [[obsidian-notion-sync]] |
| content/Tools/2024-07-29-Zettelkasten.md | [[zettelkasten]] |
| content/Tools/2024-08-02-Second-Brain-RAG.md | [[rag]], [[second-brain-rag]] |
| content/Tools/2026-03-03-Moonlight-AI-논문-리더-활용법.md | [[moonlight-ai]] |
| content/Tools/Cursor-Project-Rules.md | [[cursor-project-rules]] |
| content/Tools/Docker/2023-05-08-Docker와 VM 차이.md | [[docker]] |
| content/Tools/Docker/2023-11-09-Docker-실습.md | [[docker]] |
| content/Tools/Docker/2024-03-27-Docker Compose에서 Flask와 MySQL 연결 문제.md | [[docker]] |
| content/Tools/Git/2022-09-08-_Github_Github정리.md | [[git-basics]] |
| content/Tools/Git/2023-12-11-Git Blog Themes.md | [[static-site-generators]] |
| content/Tools/Git/2024-11-09-정리-Github CI CD - GCP.md | [[github-actions-gcp-cicd]] |
| content/Tools/Git/2024-11-17-방법-Github CI CD - GCP.md | [[github-actions-gcp-cicd]] |
| content/Tools/LangFlow.md | [[langflow]] |
| content/Tools/Mac/2025-04-18-맥북 초기 세팅.md | [[mac-dev-setup]] |
| content/Tools/Obsidian/Quartz, GitHub Pages 사용하여 Obsidian 노트 배포.md | [[quartz-publishing]] |
| content/Tools/Obsidian/검색 노출 시키는 방법.md | [[blog-seo]] |
| content/Tools/Ubuntu-Server-Setup.md | [[ubuntu-server-setup]] |
| content/Tools/바이브코딩과 커서(Cursor).md | [[vibe-coding]] |
| https://adr.github.io/ | [[agentic-decision-workflow]] |
| https://arxiv.org/html/2602.17084 | [[agentic-decision-workflow]] |
| https://atlan.com/know/llm-wiki-vs-rag-knowledge-base/ | [[llm-wiki]] |
| https://aws.amazon.com/blogs/architecture/master-architecture-decision-records-adrs-best-practices-for-effective-decision-making/ | [[agentic-decision-workflow]] |
| https://blog.starmorph.com/blog/karpathy-llm-wiki-knowledge-base-guide | [[llm-wiki]] |
| https://code.claude.com/docs/en/github-actions | [[agentic-decision-workflow]] |
| https://developers.openai.com/cookbook/examples/codex/build_code_review_with_codex_sdk | [[agentic-decision-workflow]] |
| https://docs.github.com/en/rest/activity | [[tech-intelligence-radar]] |
| https://docs.github.com/en/rest/releases | [[tech-intelligence-radar]] |
| https://docs.github.com/en/rest/repos | [[tech-intelligence-radar]] |
| https://fortelabs.com/blog/para/ | [[agentic-decision-workflow]] |
| https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f | [[llm-wiki]] |
| https://github.blog/ai-and-ml/automate-repository-tasks-with-github-agentic-workflows/ | [[agentic-decision-workflow]] |
| https://github.com/HackerNews/API | [[tech-intelligence-radar]] |
| https://github.com/prodbartist/cmds-vault | [[agentic-decision-workflow]], [[llm-wiki]] |
| https://github.com/prodbartist/cmds-vault/blob/main/90.%20Settings/91.%20Skills/cmds-llm-wiki/SKILL.md | [[llm-wiki]] |
| https://github.com/trending | [[tech-intelligence-radar]] |
| https://hn.algolia.com/api | [[tech-intelligence-radar]] |
| https://huggingface.co/papers/trending | [[tech-intelligence-radar]] |
| https://info.arxiv.org/help/api/user-manual.html | [[tech-intelligence-radar]] |
| https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview | [[agentic-decision-workflow]] |
| https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record | [[agentic-decision-workflow]] |
| https://news.hada.io/ | [[tech-intelligence-radar]] |
| https://www.atlassian.com/blog/atlassian-engineering/hula-blog-autodev-paper-human-in-the-loop-software-development-agents | [[agentic-decision-workflow]] |
| https://www.mindstudio.ai/blog/karpathy-llm-wiki-pattern-knowledge-base-without-rag | [[llm-wiki]] |
