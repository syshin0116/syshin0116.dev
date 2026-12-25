---
title: Podly 백엔드 개발 계획
date: 2024-08-17
tags:
- podly
- Backend
- project-planning
- todo
- development
- api
draft: false
enableToc: true
description: Podly 백엔드 개발을 시작하며 작성한 작업 계획과 할 일 목록
summary: "Podly 백엔드 개발을 시작하며 작성한 할 일 목록이다. 환경 설정, 데이터베이스 설계, API 구현, 뉴스 크롤링, 인증, 테스트와 CI/CD, 문서화 순서로 작업을 나눴다."
published: 2024-08-17
modified: 2026-12-26
---
Podly 백엔드 개발을 시작하면서 정리한 할 일 목록이다. 체크 상태는 작성 시점(2024년 8월 17일) 그대로다. 이후 정한 내용은 [[Projects/Podly/2024-08-31-Podly_Authentication 과정|인증 시스템 구현]], [[Projects/Podly/2024-09-01-Podly_배포|배포 전략]], [[Projects/Podly/2024-08-30-Podly_개발보고서|개발 보고서]]에 있고, AI 쪽 목록은 [[Projects/Podly/2024-08-17-Podly AI Todo|Podly AI 개발 계획]]에 따로 두었다.

원본: [Backend Todos](https://www.notion.so/53b65841ed204c799a648567d48ed891?pvs=21)

## 1. 초기 환경 설정

- [ ] 도커 설정
    - [ ] FastAPI 애플리케이션용 Dockerfile 작성
    - [ ] 도커 컴포즈(Docker Compose) 파일 작성 (DB, Redis, 애플리케이션 등 구성 요소 포함)
    - [ ] Docker 환경에서 애플리케이션 빌드 및 실행 테스트
- [ ] 환경 변수 설정
    - [ ] `.env` 파일 생성 및 환경 변수 관리 (데이터베이스, API 키, OAuth 설정 등)
- [ ] GitHub 설정
    - [ ] GitHub 리포지토리 생성 및 초기화
    - [ ] `.gitignore` 파일 설정 (예: `.env`, `__pycache__` 등)
    - [ ] GitHub 브랜치 전략 설정 (main, dev, feature 브랜치)
    - [ ] GitHub Actions 설정 (CI/CD 파이프라인)

## 2. 데이터베이스 설계 및 설정

- [ ] 데이터 모델링
    - [ ] 유저 테이블 설계 및 생성
    - [ ] 뉴스 테이블 설계 및 생성
    - [ ] 팟캐스트 테이블 설계 및 생성
- [ ] 데이터베이스 연동
    - [ ] FastAPI와 데이터베이스 연결 설정 (PostgreSQL 또는 MongoDB)
    - [ ] Alembic 설정 및 데이터베이스 마이그레이션 스크립트 작성

## 3. API 설계 및 구현

- [ ] 사용자 관리 API
    - [ ] 회원가입 API 구현
    - [ ] 로그인 API 구현 (JWT 발급)
    - [ ] 사용자 정보 조회/수정 API 구현
- [ ] 소셜 로그인 구현
    - [ ] 구글 OAuth2 로그인 구현
    - [ ] 카카오 OAuth2 로그인 구현
    - [ ] 네이버 OAuth2 로그인 구현
- [ ] 콘텐츠 제공 API
    - [ ] 뉴스 제공 API 구현
    - [ ] 날씨 정보 제공 API 구현 (외부 API 연동)
    - [ ] 할 일 목록 제공 API 구현 (외부 API 연동)
- [ ] 팟캐스트 생성 API
    - [ ] 맞춤형 팟캐스트 생성 API 구현 (TTS 연동 포함)

## 4. 뉴스 크롤링 및 데이터 처리

- [ ] 뉴스 크롤러 개발
    - [ ] 여러 뉴스 소스에서 데이터를 수집할 크롤러 개발
- [ ] 데이터 전처리
    - [ ] 크롤링된 뉴스 데이터 전처리 및 정제
    - [ ] AI 모델에 적합한 데이터 구조로 변환

## 5. 사용자 인증 및 보안 구현

- [ ] JWT 인증 시스템 구축
    - [ ] JWT 발급 및 검증 로직 구현
    - [ ] 사용자 인증 미들웨어 설정
- [ ] OAuth2 소셜 로그인
    - [ ] 구글, 카카오, 네이버 소셜 로그인 로직 구현
    - [ ] 소셜 로그인 계정 연결 및 생성 로직 구현
- [ ] 데이터 보호 및 암호화
    - [ ] 사용자 비밀번호 해싱 및 저장
    - [ ] 민감한 데이터 암호화 및 보호

## 6. 자동화된 테스트 및 CI/CD 설정

- [ ] GitHub Actions를 사용한 CI/CD 파이프라인 설정
- [ ] 테스트 및 배포 자동화 설정

## 7. 문서화 및 협업

- [ ] API 문서화
    - [ ] Swagger 또는 Postman을 사용한 API 문서 작성
- [ ] 데이터베이스 스키마 문서화
    - [ ] 데이터베이스 설계 문서 작성 및 유지
