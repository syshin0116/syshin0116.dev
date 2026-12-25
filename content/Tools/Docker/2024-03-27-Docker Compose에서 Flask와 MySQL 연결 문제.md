---
title: Docker Compose Flask-MySQL 연결 문제 해결
date: 2024-03-27
tags:
- docker
- docker-compose
- flask
- mysql
- troubleshooting
- networking
draft: false
enableToc: true
description: "Docker Compose에서 Flask 컨테이너가 MySQL에 접속하지 못할 때 확인한 순서와 접속 주소 설정 방법"
summary: "WSL 환경의 Docker Compose에서 Flask 컨테이너가 MySQL 컨테이너에 접속하지 못한 문제를 점검한 기록이다. 계정 권한에 이상이 없음을 확인한 뒤 네트워크와 접속 주소를 점검하고, localhost 대신 컨테이너 이름을 쓰도록 연결 정보를 수정했다."
published: 2024-03-27
modified: 2026-12-26
---
WSL(Windows Subsystem for Linux)의 Docker Compose로 Flask(백엔드), MySQL(DB), Nginx(프록시)를 실행했는데 Flask가 MySQL에 접속하지 못했다. MySQL 계정과 권한에는 문제가 없었고, Flask의 접속 주소를 MySQL 컨테이너 이름으로 수정하고 컨테이너를 재시작했다.

## 문제 상황

- MySQL에 `test@%` 계정을 만들고 proposalDB 권한을 부여했다.
- Flask에서 pymysql로 접속을 시도했지만 실패했다.

## 확인한 순서

### 1. 같은 네트워크에 있는지 확인

`docker network ls`로 네트워크를 찾고, Flask와 MySQL 컨테이너가 같은 네트워크에 연결됐는지 확인한다. 연결된 컨테이너는 `docker network inspect <network_name>`에 표시된다.

### 2. MySQL 계정과 권한 확인

MySQL 컨테이너에 접속한다.

```bash
docker exec -it <mysql_container_name> mysql -u root -p
```

계정과 권한을 조회한다.

```sql
SELECT User, Host FROM mysql.user;
SHOW GRANTS FOR 'test'@'%';
```

`kadap@%` 계정이 있었고 proposalDB의 전체 권한도 부여돼 있어 네트워크 연결 문제일 가능성이 높다고 판단했다.

### 3. 접속 주소 수정

Flask 코드의 호스트, 포트, 사용자, 비밀번호를 확인하고 연결 부분을 수정했다.

```text
mysql://kadap:비밀번호@<mysql_container_name>/proposalDB
```

컨테이너 안에서 `localhost`는 그 컨테이너 자신을 가리키므로 MySQL에 닿지 않는다. Compose는 서비스마다 이름을 등록하므로 [서비스 이름을 호스트로 쓴다](https://docs.docker.com/compose/how-tos/networking/). 컨테이너의 내부 IP는 다시 만들 때 바뀔 수 있어 쓰지 않는 것이 좋다. 포트도 호스트에 공개한 번호 대신 컨테이너의 포트인 3306을 쓴다.

### 4. 컨테이너 재시작

```bash
docker restart <flask_container_name> <mysql_container_name>
```

코드를 이미지에 복사해 쓰거나 Compose 파일을 바꿨다면 재시작만으로는 반영되지 않는다. 이때는 `docker compose up -d --build`로 다시 만든다.

### 5. 그래도 안 되면 볼 것

Flask와 MySQL의 로그에서 오류 종류를 확인한다. `Can't connect`나 `Connection refused`는 주소, 포트, MySQL의 준비 상태를, `Access denied`는 계정과 비밀번호를 가리킨다.

같은 Compose 네트워크 안의 통신이라면 WSL 방화벽에서 3306 포트를 열 필요가 없다. 호스트의 DB 도구로 접속할 때만 포트를 공개하며, 이때도 `127.0.0.1:3306:3306`으로 묶어 외부에서 접근하지 못하게 한다.

## Compose 설정 예시

서비스 이름으로 접속하고, MySQL이 준비된 뒤 Flask를 시작하는 구성이다. 비밀번호는 파일에 적지 않고 환경 변수로 넘긴다.

```yaml
services:
  db:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD}
      MYSQL_DATABASE: proposalDB
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h localhost"]
      interval: 5s
      retries: 10
  api:
    build: .
    environment:
      DB_HOST: db
      DB_PORT: "3306"
    depends_on:
      db:
        condition: service_healthy
```

## 계정의 Host 값

MySQL 계정의 `%`는 모든 호스트에서 접속을 허용한다는 뜻이다. `test@localhost`는 MySQL 컨테이너 안에서 접속할 때만 쓰이는 별도 계정이므로, 이것을 추가해도 다른 컨테이너의 접속이나 `test@%`의 범위에는 영향이 없다. 보안을 강화하려면 애플리케이션 계정에 필요한 데이터베이스 권한만 주고 3306 포트를 외부에 공개하지 않는다.
