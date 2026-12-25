---
title: JS 함수 최적화
date: 2024-07-03
tags:
- javascript
- optimization
- code-refactoring
- web-development
draft: false
enableToc: true
description: "비어 있는 첫 입력 요소를 찾아 값을 넣는 자바스크립트 함수를 읽기 쉽게 고치고, 동등 비교 연산자의 차이를 정리"
summary: "비어 있는 첫 번째 입력 요소에 값을 넣는 자바스크립트 함수를 리팩터링한다. var를 const와 let으로 바꾸고, 상태 변수를 없애고, 찾는 즉시 반환하도록 고치되 동작은 그대로 유지한다. 빈 문자열 검사와 관련된 ===와 ==의 차이도 표로 정리한다."
published: 2024-07-03
modified: 2026-12-26
---
비어 있는 첫 번째 입력 요소를 찾아 값을 넣는 함수를 읽기 쉽게 고친다. 여기서 말하는 최적화는 리팩터링에 가깝다. 두 코드 모두 빈 입력을 찾으면 반복을 멈추므로 DOM 조회 횟수는 같고, 달라지는 것은 변수의 수와 코드의 길이이다.

## 원본 코드

```javascript
var setFirstEmptyInput = function(new_value) {
	var found = false;
	var i = 1;
	var elem = document.getElementById('input' + i);
	while (elem !== null) {
	   if (elem.value === '') {
		  found = true;
		  break;
	   }
	   i++;
	   elem = document.getElementById('input' + i);
	}
	if (found) elem.value = new_value;
	return elem;
};
```

이 함수는 `input1`, `input2`처럼 번호가 이어지는 ID를 차례로 조회해 값이 비어 있는 첫 요소를 찾고 새 값을 넣는다. 번호가 중간에 빠지면 그 뒤의 요소는 확인하지 않는다.

고칠 점은 다음과 같다.

1. `found`가 없어도 된다. 요소를 찾은 자리에서 값을 넣고 반환하면 된다.
2. 요소를 조회하는 코드가 반복문 앞과 안에 두 번 나온다.
3. 재할당 여부가 드러나지 않는 `var`를 쓴다.
4. 빈 입력이 없으면 `null`을 반환하지만, 마지막 줄의 `return elem`만 봐서는 알기 어렵다.

## 개선한 코드

```javascript
const setFirstEmptyInput = function(new_value) {
    let i = 1;
    let elem;
    while (elem = document.getElementById(`input${i++}`)) {
        if (elem.value === '') {
            elem.value = new_value;
            return elem;
        }
    }
    return null;
};
```

- 함수는 `const`, 반복 중 바뀌는 변수는 `let`으로 선언했다.
- 빈 요소를 찾으면 값을 넣고 바로 반환한다.
- 문자열 연결을 템플릿 리터럴로 바꿨다.
- 빈 입력이 없으면 `null`을 반환한다는 점을 코드에 드러냈다.

`while` 조건 안에서 할당하는 방식은 짧지만, `===`를 잘못 쓴 것으로 오해하기 쉽다. 린트 규칙에 걸리거나 팀에서 피하는 스타일이면 다음 방식을 쓴다.

## 조건을 분리한 코드

```javascript
const setFirstEmptyInput = function(new_value) {
	for (let i = 1; ; i++) {
		const elem = document.getElementById(`input${i}`);

		if (elem === null) {
			return null;
		}

		if (elem.value === '') {
			elem.value = new_value;
			return elem;
		}
	}
};
```

종료 조건은 반복문 안에 있다. 요소가 없을 때와 값이 비어 있을 때의 처리가 나뉘어 있어 앞의 코드보다 길지만 읽기 쉽다. 세 버전은 빈 입력이 있을 때, 모두 채워졌을 때, 입력이 하나도 없을 때 같은 결과를 낸다.

## 빈 문자열 검사와 비교 연산자

위 코드는 `elem.value === ''`로 빈 문자열을 검사한다. `===`는 타입을 변환하지 않고 값과 타입을 비교하므로 `5 === '5'`는 `false`이다. `==`는 타입을 변환한 뒤 비교해 예상과 다른 결과가 나올 수 있다.

| 비교 | === | == |
|------|-----|-----|
| `null` vs `undefined` | `false` | `true` |
| `''` vs `null` | `false` | `false` |
| `''` vs `undefined` | `false` | `false` |
| `0` vs `''` | `false` | `true` |
| `false` vs `''` | `false` | `true` |

세 값은 불리언으로 평가하면 모두 `false`이지만 타입과 의미가 다르다.

| 값 | `typeof` 결과 | 의미 |
|---|---|---|
| `''` | `string` | 길이가 0인 문자열 |
| `null` | `object`(초기 구현의 버그가 남은 것) | 값이 없음을 명시 |
| `undefined` | `undefined` | 값이 할당되지 않음 |

- 기본으로 `===`를 쓴다.
- 빈 문자열은 `=== ''`로 검사한다. `!value`로 검사하면 `0`이나 `null`도 함께 걸린다.
- `null`과 `undefined`를 구분할 필요가 없을 때는 `value == null`로 둘을 한 번에 검사할 수 있다.

연산자별 변환 규칙은 [MDN의 동등 연산자 문서](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Equality)에 있다. 원본 코드를 직접 고칠 수 없는 외부 라이브러리라면 [[Monkey Patching]]으로 실행 중에 함수를 바꾸는 방법도 있다.
