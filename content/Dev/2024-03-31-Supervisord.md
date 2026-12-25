---
title: Supervisord를 활용한 프로세스 관리
date: 2024-03-31
tags:
- supervisord
- process-management
- flask
- celery
- redis
- docker
- devops
draft: false
enableToc: true
description: "도커 컨테이너 하나에서 Flask, Celery, Redis를 Supervisord로 관리하며 연결과 로그 문제를 해결한 기록"
summary: "Supervisord는 UNIX 계열 시스템에서 여러 프로세스를 시작하고, 종료되면 다시 실행하고, 로그를 모으는 도구이다. Docker 컨테이너 하나에서 Flask, Celery, Redis를 함께 실행하면서 겪은 Celery와 Redis의 연결 문제와 로그 누락을 supervisord.conf 설정으로 해결한 과정을 정리한다."
published: 2024-03-31
modified: 2026-12-26
---
프로젝트에서 Flask, Celery, Redis를 도커 컨테이너 하나에서 함께 실행해야 했다. 프로세스를 관리하려고 Supervisord를 도입했고, Celery가 Redis에 연결하지 못하는 문제와 Flask, Celery 로그가 기록되지 않는 문제도 `supervisord.conf` 설정으로 해결했다.

## Supervisord가 하는 일

Supervisord는 UNIX 계열 운영체제에서 여러 프로세스를 모니터링하고 제어하는 클라이언트/서버 시스템이다. 웹 서버나 작업 큐처럼 계속 떠 있어야 하는 프로세스를 관리한다.

- 자동 시작과 재시작: Supervisord가 뜰 때 프로세스를 함께 시작하고, 예상치 못하게 종료되면 다시 실행한다. 프로세스가 종료되지 않고 멈춰 있는 상태는 감지하지 못한다.
- 로그: 프로세스의 stdout과 stderr를 파일로 저장한다.
- 명령줄 도구: `supervisorctl`로 상태를 확인하고 프로세스를 시작하거나 중지한다.
- 웹 인터페이스: 설정으로 켜면 브라우저에서 상태 확인, 시작과 중지, 로그 조회를 할 수 있다.

프로세스별 시작 명령, 로그 위치, 종료됐을 때의 동작은 모두 `supervisord.conf`에 적는다. 기본값인 `autorestart=unexpected`는 종료 코드가 예상 범위를 벗어날 때만 재시작하고, `true`로 두면 종료 코드와 관계없이 재시작한다([설정 문서](https://supervisord.org/configuration.html)).

> [!warning] 웹 인터페이스는 외부에 공개하지 않는다
> `inet_http_server`는 기본적으로 인증이 없고 암호화도 지원하지 않는다. 접속하면 프로세스를 제어하고 로그를 볼 수 있으므로 `127.0.0.1:9001`처럼 localhost에만 바인딩한다. 공식 문서도 공용 인터넷에 노출하지 말라고 안내한다.

## 쓰는 경우

- 애플리케이션 배포: Django나 Flask 앱, Celery 워커처럼 함께 떠 있어야 하는 프로세스 관리
- 컨테이너: 한 컨테이너에서 여러 프로세스를 실행해야 할 때. Docker는 [컨테이너 하나에 서비스 하나](https://docs.docker.com/engine/containers/multi-service_container/)를 권장하므로, 나눌 수 있으면 Docker Compose로 나누는 편이 낫다.
- 개발 환경: 애플리케이션의 모든 구성 요소가 실행 중인지 확인할 때

## 프로젝트에서 해결한 문제

1. 프로세스 관리: Flask, Celery, Redis의 시작, 중지, 재시작을 `supervisord.conf`에서 관리했다.
2. 로그 누락: 프로세스마다 로그 파일 경로를 지정하고 표준 오류를 표준 출력으로 리다이렉션했다.
3. Celery와 Redis 연결: 두 프로세스가 같은 컨테이너에 있으므로 Redis 주소를 `localhost`로 설정했다. Redis를 별도 컨테이너로 분리하면 `localhost` 대신 서비스 이름을 써야 한다.
4. 보안 경고: root가 아닌 사용자로 실행하도록 바꿨다.

로그 설정은 다음과 같은 형태이다. 아래는 컨테이너의 표준 출력으로 로그를 보내는 예시이며, 이렇게 하면 `docker logs`로 볼 수 있다.

```ini
[supervisord]
nodaemon=true
logfile=/dev/null
logfile_maxbytes=0

[program:flask]
command=gunicorn -b 0.0.0.0:5000 app:app
autorestart=true
redirect_stderr=true
stdout_logfile=/dev/fd/1
stdout_logfile_maxbytes=0
```

컨테이너에서는 `nodaemon=true`가 필요하다. Supervisord가 백그라운드로 넘어가면 컨테이너의 주 프로세스가 끝나 컨테이너도 종료된다. `/dev/fd/1`은 크기 기준으로 로그를 회전할 수 없으므로 `stdout_logfile_maxbytes`를 `0`으로 둔다.
