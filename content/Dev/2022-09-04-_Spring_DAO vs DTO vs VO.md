---
title: Spring - DAO vs DTO vs VO
date: 2022-09-04
tags:
- spring
- java
- dao
- dto
- vo
- design-pattern
draft: false
enableToc: true
description: "데이터 접근을 맡는 DAO, 계층 사이의 데이터를 나르는 DTO, 값 자체를 나타내는 VO의 역할과 차이"
summary: "DAO는 데이터베이스 접근을 전담하는 객체이고, DTO는 계층 간 데이터 전달용 객체, VO는 값으로 비교하는 불변 객체이다. 이름이 비슷해 혼용되는 세 용어를 역할, 가변성, 비교 기준으로 구분하고 커넥션 풀과 DAO의 관계를 정리한다."
published: 2022-09-04
modified: 2026-12-26
---
DAO는 데이터베이스 접근을 맡고, DTO는 계층 사이에서 데이터를 나르며, VO는 값 자체를 나타낸다. DTO와 VO는 혼용되기도 하지만 용도와 가변성이 다르다.

| 구분 | DAO | DTO | VO |
|---|---|---|---|
| 풀어 쓴 이름 | Data Access Object | Data Transfer Object | Value Object |
| 역할 | DB 조회와 조작 전담 | 계층 간 데이터 전달 | 특정한 비즈니스 값 표현 |
| 가변성 | 해당 없음 | 보통 가변(setter 사용) | 불변(getter만 제공) |
| 같음의 기준 | 해당 없음 | 보통 비교하지 않음 | 담긴 값이 같으면 같음 |

## DAO: 데이터 접근 전담 객체

DAO는 DB를 사용해 데이터를 조회하거나 조작하는 기능을 전담하는 객체이다. 비즈니스 로직과 저수준의 DB 접근 로직을 분리하고, 도메인 로직에서 persistence mechanism(DB에 데이터를 CRUD하는 계층)을 숨기려고 쓴다. 잘 설계하면 저장 방식이 바뀌어도 도메인 로직은 두고 DAO만 바꾸면 된다. [Oracle의 DAO 패턴 설명](https://www.oracle.com/java/technologies/data-access-object.html)도 리소스의 API를 비즈니스 로직에 결합하지 않고 데이터에 접근하게 하는 것을 목적으로 든다.

사용하는 쪽은 DAO 인터페이스에 의존하고, 실제 DB 접근은 그 인터페이스의 구현체가 처리한다.

### 커넥션 풀과의 관계

웹 서버가 요청마다 DB 커넥션을 새로 만들면 비용이 크다. 게시판 하나만 봐도 목록을 볼 때, 글을 읽을 때, 글을 쓸 때마다 커넥션이 필요하다. 커넥션 풀(ConnectionPool)은 커넥션 객체를 미리 여러 개 만들어 두고, 쓸 때 빌려준 뒤 다 쓰면 돌려받아 이 비용을 줄인다.

DAO는 풀에서 커넥션을 빌려 쿼리를 실행하고 반환하는 코드를 한곳에 모은다. 커넥션을 재사용하는 것은 커넥션 풀의 역할이며, DAO 하나가 커넥션 하나를 계속 붙잡고 있는 구조는 아니다.

## DTO: 계층 간 데이터 전달 객체

DTO는 controller, view, business 계층, persistent 계층 사이에서 데이터를 주고받을 때 쓰는 객체이다. 폼 필드와 이름이 같은 속성을 둔 자바빈에 입력값을 매핑해 비즈니스 계층으로 보내는 경우가 대표적이다. 폼 데이터 빈과 데이터베이스 테이블 빈이 여기에 속한다.

일반적인 DTO에는 로직이 없다. 속성과 getter, setter만 두고, 필요하면 `toString()`, `equals()` 같은 Object 클래스의 메서드를 작성한다. 전달할 데이터마다 클래스를 선언해야 하므로 코드가 늘어나는 단점이 있다.

DTO는 원래 원격 호출 횟수를 줄이려고 나온 패턴이다. Martin Fowler는 DTO를 [메서드 호출 수를 줄이기 위해 프로세스 사이에서 데이터를 나르는 객체](https://martinfowler.com/eaaCatalog/dataTransferObject.html)로 정의한다. 여러 번 호출할 데이터를 객체 하나에 담아 한 번에 보내는 방식이다.

## VO: 값을 나타내는 불변 객체

VO는 값 자체를 표현한다. 불변으로 만들기 때문에 중간에 값을 바꿀 수 없고, 다른 값이 필요하면 새 객체를 만든다. 예를 들어 `Color` 클래스로 빨강을 표현할 때는 `Color.RED`를 쓰며, 값을 읽는 기능만 제공한다.

두 VO는 담긴 값이 같으면 같은 것으로 본다. 그래서 자바에서는 `equals()`와 `hashCode()`를 값 기준으로 구현한다. 자세한 설명은 [Martin Fowler의 Value Object](https://martinfowler.com/bliki/ValueObject.html)에 있다.

### DTO와의 차이

담긴 데이터를 getter로 읽는 점은 같다. DTO는 계층 간 통신에 쓰는 가변 객체이고, VO는 특정한 비즈니스 값을 담는 불변 객체이다. 오래된 자료에서는 DTO를 VO라고 부르기도 하므로, 글을 읽을 때 어느 뜻으로 썼는지 확인해야 한다.
