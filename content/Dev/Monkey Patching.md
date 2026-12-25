---
title: Monkey Patching
date: 2024-03-17
tags:
- python
- Programming
- monkey-patching
- code-modification
- runtime
- debugging
draft: false
enableToc: true
description: "실행 중에 함수나 메서드를 바꾸는 몽키 패칭의 개념과 Python 예제, 적용되지 않는 경우와 주의할 점"
summary: "몽키 패칭(Monkey Patching)은 원본 소스를 고치지 않고 실행 중에 함수나 메서드를 바꾸는 기법이다. Python 예제로 모듈 함수, 클래스 메서드, 서드파티 라이브러리, 테스트에 적용하는 방법을 보이고, 패치가 적용되지 않는 경우와 지켜야 할 점을 정리한다."
published: 2024-03-17
modified: 2026-12-26
---
[google-play-scraper](https://github.com/JoMingyu/google-play-scraper) 사용법을 익히다가, 유저들이 라이브러리의 문제를 몽키 패칭(Monkey Patching)으로 피해 가는 것을 보았다. 최근 진행 중인 프로젝트에서도 라이브러리에 없는 기능을 직접 추가해야 했는데, 몽키 패치를 썼다면 더 간단했을 것 같다.

몽키 패칭은 원본 소스를 고치지 않고 실행 중에 함수, 메서드, 속성을 바꾸는 기법이다. 외부 라이브러리의 버그를 급히 우회하거나 테스트에서 외부 호출을 대체할 때 쓸모가 있다. 다만 코드를 추적하기 어려워지고 라이브러리를 업데이트하면 깨질 수 있어 임시 해결책으로 쓰는 것이 좋다.

## 용어의 유래

'Guerrilla Patch'(게릴라 패치)에서 나온 말로 알려져 있다. 정규 업데이트 절차를 거치지 않고 코드를 바꾼다는 뜻이었는데, 'Guerrilla'가 발음이 비슷한 'Gorilla'로 바뀌고 다시 'Monkey'가 되었다고 한다.

## 언어별 지원

- Python: 모듈, 클래스, 인스턴스의 속성을 실행 중에 바꿀 수 있다. `int` 같은 내장 타입은 바꿀 수 없다.
- JavaScript: 프로토타입 기반 언어로 객체와 함수를 쉽게 바꿀 수 있다.
- Ruby: 클래스를 다시 열어 메서드를 추가하거나 바꿀 수 있다.
- Objective-C: 런타임에 메서드를 교체하는 메서드 스위즐링(Method Swizzling)을 지원한다.

Java나 C++ 같은 정적 타입 언어에서는 훨씬 제한적이거나 불가능하다.

## Python 예제

### 모듈의 함수 바꾸기

`some_module.py`에 다음 함수가 있다고 하자.

```python
# some_module.py
def greet():
    return "안녕하세요, 세상!"
```

모듈의 속성에 새 함수를 대입하면 이후 `some_module.greet()` 호출은 새 함수로 연결된다.

```python
import some_module

print(some_module.greet())  # 출력: 안녕하세요, 세상!

def custom_greet():
    return "안녕하세요, 우주!"

# 모듈의 속성을 교체
some_module.greet = custom_greet

print(some_module.greet())  # 출력: 안녕하세요, 우주!
```

패치하기 전에 `from some_module import greet`로 가져온 코드는 원래 함수를 계속 가리키므로 바뀌지 않는다. 패치는 프로그램을 시작할 때 다른 모듈이 함수를 가져가기 전에 적용하거나, 그 이름을 쓰는 모듈의 속성을 바꿔야 한다.

### 클래스 메서드 바꾸기

원래 메서드를 저장해 두면 새 메서드에서 이어서 호출할 수 있다.

```python
class Calculator:
    def add(self, a, b):
        return a + b
    
    def subtract(self, a, b):
        return a - b

# 원래 메서드 저장
original_add = Calculator.add

# 로깅 기능이 추가된 새로운 메서드
def add_with_logging(self, a, b):
    print(f"더하기 연산: {a} + {b}")
    return original_add(self, a, b)

# 메서드 패치
Calculator.add = add_with_logging

# 패치된 메서드 사용
calc = Calculator()
result = calc.add(5, 3)  # 출력: "더하기 연산: 5 + 3"
print(result)  # 출력: 8
```

실행 시간을 재는 코드도 같은 방식으로 덧붙일 수 있다. 원래 함수를 호출하기 전후에 `time.perf_counter()`로 시각을 재면 된다.

### 서드파티 라이브러리에 기본값 추가하기

`requests`는 `timeout`을 지정하지 않으면 응답을 기한 없이 기다린다. 다음은 `requests.get`에 기본 타임아웃을 넣는 예시이다.

```python
import requests

# 원래 함수 저장
original_get = requests.get

# 타임아웃 값을 추가한 새 함수
def get_with_timeout(*args, **kwargs):
    if 'timeout' not in kwargs:
        kwargs['timeout'] = 10
    return original_get(*args, **kwargs)

# 함수 패치
requests.get = get_with_timeout

response = requests.get('https://example.com')
```

이 패치는 `requests.get`으로 호출할 때만 적용된다. `requests.Session().get()`이나 `requests.post()`에는 타임아웃이 설정되지 않는다. 직접 작성하는 코드라면 패치하지 말고 `timeout`을 인자로 넘기거나 감싸는 함수를 만드는 편이 낫다.

### 특정 환경에서만 적용하기

특정 운영체제에서만 생기는 문제라면 조건을 걸어 범위를 좁힌다. 아래는 구조만 보이는 예시이다.

```python
import sys
import problematic_library

if sys.platform == 'win32':
    original_function = problematic_library.function

    def fixed_function(*args, **kwargs):
        # Windows 환경에 맞게 인자나 결과를 고친다
        return original_function(*args, **kwargs)

    problematic_library.function = fixed_function
```

## 테스트에서 쓰기

테스트에서는 외부 API 호출을 모의 함수로 바꿀 때 쓴다. 직접 구현하면 테스트가 끝난 뒤 원래 함수를 복원해야 한다.

```python
# 외부 API 호출을 시뮬레이션하는 테스트
import my_module
import unittest

class TestAPI(unittest.TestCase):
    def setUp(self):
        # 원래 함수 저장
        self.original_api_call = my_module.api_call
        
        # 테스트용 모의 함수
        def mock_api_call(endpoint, data):
            return {"status": "success", "data": "test data"}
        
        # 몽키 패치 적용
        my_module.api_call = mock_api_call
    
    def tearDown(self):
        # 테스트 후 원래 함수 복원
        my_module.api_call = self.original_api_call
    
    def test_process_data(self):
        result = my_module.process_data("test")
        self.assertEqual(result, "processed: test data")
```

표준 라이브러리의 [`unittest.mock.patch`](https://docs.python.org/3/library/unittest.mock.html)를 쓰면 저장과 복원을 대신 처리하고, 호출 여부도 확인할 수 있다.

```python
from unittest.mock import patch

class TestAPIWithPatch(unittest.TestCase):
    @patch("my_module.api_call", return_value={"status": "success", "data": "test data"})
    def test_process_data(self, mock_api_call):
        self.assertEqual(my_module.process_data("test"), "processed: test data")
        mock_api_call.assert_called_once()
```

## 단점과 지킬 점

코드에 적힌 함수와 실제로 실행되는 함수가 달라져 디버깅이 어렵다. 같은 함수를 쓰는 다른 코드에도 영향이 가고, 라이브러리의 내부 구조가 바뀌면 패치가 동작하지 않는다. 그래서 다음을 지키는 것이 좋다.

1. 이유와 제거 조건을 주석이나 문서로 남긴다. 관련 이슈나 고쳐질 버전이 있으면 함께 적는다.
2. 필요한 부분만 바꾸고, 특정 환경에서만 필요하면 조건을 건다.
3. 원래 함수를 저장해 두고 필요할 때 복원한다.
4. 패치가 의존하는 라이브러리 버전을 고정한다.
5. 임시 해결책으로 보고, 원본 저장소에 수정을 제안하거나 정식 확장 지점이 있는지 찾는다.

직접 수정할 수 있는 코드라면 패치할 필요 없이 [[JS 함수 최적화]]처럼 코드 자체를 고친다. 라이브러리를 엮어 쓴 구성은 [[통합 프로젝트 기술]]에 정리했다.
