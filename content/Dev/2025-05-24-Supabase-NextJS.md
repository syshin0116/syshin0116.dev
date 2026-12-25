---
title: Supabase-NextJS
date: 2025-05-24
tags:
- Supabase
- Nextjs
- project
- HostIt
- project-starter
draft: false
enableToc: true
description: with-supabase 템플릿으로 Next.js 프로젝트를 시작하고 인증, RLS 정책, 실시간 구독을 설정하는 방법을 정리한다.
summary: "Supabase의 with-supabase 템플릿은 쿠키 기반 인증과 TypeScript, Tailwind CSS가 설정된 Next.js 프로젝트를 만든다. 새 프로젝트를 시작하거나 기존 프로젝트에 필요한 파일만 옮기는 방법, RLS 정책과 실시간 구독을 켤 때 빠뜨리기 쉬운 설정, 2025년 5월 이후 바뀐 파일 이름과 API 키를 정리한다."
published: 2025-05-24
modified: 2026-12-25
---
[[Hostit 개요|Hostit]]이라는 사이드 프로젝트를 빠르게 진행하면서 최신 기술도 써 보려고 조사하다가 Supabase와 Next.js 조합을 골랐다. Hostit은 LangChain의 Model Context Protocol(MCP)을 활용한 AI 도구 관리 플랫폼이라 사용자 인증, 사용자별 프로필 저장, 서버 관리, 실시간 채팅이 필요했다([[Hostit 구조|Hostit의 구조]]). Supabase는 PostgreSQL 위에 인증, 스토리지, 실시간 구독을 함께 제공해 이 요구를 한 서비스로 처리할 수 있었다.

새 프로젝트라면 `with-supabase` 템플릿으로 시작하는 것이 가장 빠르다. 로그인 화면과 세션 처리는 템플릿에 들어 있으므로, 직접 정해야 할 것은 테이블마다 누가 어떤 행을 읽고 쓸지 제한하는 RLS(Row Level Security) 정책이다.

## 2026년 12월 기준으로 달라진 점

본문의 명령과 코드는 2025년 5월 템플릿 기준이다. [현재 템플릿](https://github.com/vercel/next.js/tree/canary/examples/with-supabase)과는 이름과 경로가 다르다.

| 항목 | 2025년 5월(본문) | 2026년 12월 |
|---|---|---|
| 클라이언트 코드 | `utils/supabase/` | `lib/supabase/` |
| 세션 갱신 | `middleware.ts` | `proxy.ts`(Next.js 16부터) |
| 공개 키 환경 변수 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| 인증 경로 | `/login`, `/signup` | `/auth/login`, `/auth/sign-up` |

기존 anon key와 service_role key는 각각 publishable key와 secret key로 [대체되는 중이다](https://supabase.com/docs/guides/api/api-keys). 새 프로젝트는 처음부터 새 키를 쓴다.

## 프로젝트 시작

### 템플릿으로 새 프로젝트 만들기

```bash
# 템플릿으로 새 프로젝트 생성
npx create-next-app -e with-supabase my-app

# 프로젝트 이동
cd my-app

# 환경 변수 설정
cp .env.example .env.local
```

템플릿에는 App Router, TypeScript, Tailwind CSS 설정과 브라우저용, 서버용 Supabase 클라이언트, 인증 페이지, 미들웨어, 기본 레이아웃이 들어 있다.

### 기존 프로젝트에 추가하기

기존 Next.js 프로젝트에는 라이브러리를 설치하고 템플릿에서 필요한 파일만 옮긴다.

```bash
# Supabase 라이브러리 설치
npm install @supabase/supabase-js @supabase/ssr

# 템플릿에서 필요한 파일들 복사:
# - utils/supabase/ (클라이언트 설정)
# - middleware.ts (인증 미들웨어)
# - app/login/, app/auth/ (인증 페이지)
```

클라이언트 설정과 미들웨어는 함께 옮겨야 한다. 서버 컴포넌트는 쿠키를 쓸 수 없어서, 미들웨어가 만료된 토큰을 갱신해 쿠키에 저장하지 않으면 로그인이 풀린다.

### 환경 변수 연결

1. [database.new](https://database.new)에서 새 Supabase 프로젝트를 만든다.
2. 프로젝트 설정에서 Project URL과 anon key를 복사한다.
3. `.env.local`의 값을 바꾼다.

```bash
# .env.local
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

`NEXT_PUBLIC_`으로 시작하는 값은 브라우저 코드에 포함된다. anon key는 공개를 전제로 한 키이고, 데이터는 RLS 정책이 보호한다. RLS를 우회하는 service role key는 서버에서만 쓰고 이 접두사를 붙이지 않는다. `.env.local`은 템플릿의 `.gitignore`에 들어 있으므로 커밋되지 않는다.

`npm run dev`로 서버를 실행하고 `http://localhost:3000`에 접속한다. 환경 변수를 설정하기 전에는 연결 안내가 나온다.

![환경 변수를 설정하기 전 템플릿 첫 화면. Supabase 프로젝트 생성과 환경 변수 설정 안내가 표시된다](https://i.imgur.com/mqwVlrI.png)

설정한 뒤에는 안내가 바뀌고 로그인 화면을 쓸 수 있다.

![환경 변수를 설정한 뒤의 템플릿 첫 화면](https://i.imgur.com/v6omMHw.png)

![템플릿에 포함된 이메일과 비밀번호 로그인 화면](https://i.imgur.com/W79HKNb.png)

이메일 인증 과정도 들어 있지만, 나는 구글, 깃허브, 카카오 등 소셜 인증만 사용할 예정이라 제거할 계획이다.

## 요청 처리와 인증

브라우저의 요청은 미들웨어에서 세션을 갱신한 뒤 서버 컴포넌트로 간다. 어떤 행을 돌려줄지는 마지막에 데이터베이스의 RLS 정책이 정한다.

```mermaid
flowchart TB
    B[브라우저 요청] --> M[미들웨어: 토큰 갱신]
    M -->|보호 경로, 로그인 안 함| L[로그인 페이지]
    M -->|통과| S[서버 컴포넌트]
    S -->|사용자 토큰으로 조회| R{RLS 정책}
    R -->|허용된 행만| D[(PostgreSQL)]
```

서버 코드에서 로그인 여부를 판단할 때는 `getSession()`의 결과를 믿지 않는다. 쿠키의 값을 읽을 뿐 토큰을 다시 검증한다고 보장하지 않기 때문이다. [Supabase 문서](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs)는 서명을 검증하는 `getClaims()`를 쓰라고 안내한다. 권한 검사를 둘 위치는 [[2025-05-02-웹 인증과 보안|웹 인증과 보안]]에서 다뤘다.

## 테이블과 RLS 정책

SQL Editor에서 샘플 테이블을 만들고 누구나 읽을 수 있는 정책을 붙인다.

```sql
-- 간단한 테이블 생성
create table posts (
  id bigint primary key generated always as identity,
  title text not null,
  content text,
  created_at timestamp with time zone default now()
);

-- 공개 읽기 권한
alter table posts enable row level security;
create policy "Public can read posts" on posts for select using (true);
```

RLS를 켜고 정책을 만들지 않으면 anon key로는 오류 없이 빈 결과가 나온다. 조회 결과가 비어 있으면 데이터보다 정책을 먼저 확인한다.

공개 글만 보여 주고 작성자만 글을 쓰게 하려면 판단에 쓸 컬럼을 추가하고 정책을 바꾼다. 같은 작업에 붙은 정책은 기본적으로 OR로 결합되므로, `using (true)` 정책을 남겨 두면 비공개 글까지 모두 보인다.

```sql
alter table posts
  add column author_id uuid references auth.users (id) default auth.uid(),
  add column published boolean not null default false;

drop policy "Public can read posts" on posts;

-- 공개 글 읽기
create policy "Public read" on posts
for select using (published = true);

-- 본인 글만 작성
create policy "Auth write" on posts
for insert to authenticated
with check (auth.uid() = author_id);
```

프로필처럼 본인만 접근하는 테이블에는 모든 작업에 같은 조건을 건다.

```sql
-- 사용자별 데이터 접근
create policy "Users see own data" on profiles
for all using (auth.uid() = user_id);
```

## 데이터 조회와 타입 생성

서버 컴포넌트에서는 서버용 클라이언트로 바로 조회한다. 목록 화면에서는 필요한 컬럼과 행 수를 지정한다.

```tsx
// app/posts/page.tsx
import { createClient } from '@/utils/supabase/server'

export default async function PostsPage() {
  const supabase = await createClient()
  const { data: posts, error } = await supabase
    .from('posts')
    .select('id, title, content')
    .order('created_at', { ascending: false })
    .limit(10)

  if (error) throw error

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Posts</h1>
      {posts.map(post => (
        <div key={post.id} className="mb-4 p-4 border rounded">
          <h2 className="font-semibold">{post.title}</h2>
          <p className="text-gray-600">{post.content}</p>
        </div>
      ))}
    </div>
  )
}
```

현재 템플릿은 `/`, `/login`, `/auth` 외의 경로를 로그인 페이지로 보낸다. `/posts`를 로그인 없이 열려면 `lib/supabase/proxy.ts`의 조건에 이 경로를 추가한다.

테이블 구조에서 TypeScript 타입을 만들 수 있다. 스키마가 바뀔 때마다 다시 실행한다.

```bash
npx supabase gen types typescript --project-id YOUR_PROJECT_ID > types/supabase.ts
```

## 실시간 구독

테이블의 변경을 구독하려면 먼저 [Realtime publication에 테이블을 추가해야 한다](https://supabase.com/docs/guides/realtime/postgres-changes).

```sql
alter publication supabase_realtime add table posts;
```

클라이언트 컴포넌트에서는 채널을 열고 변경을 받는다.

```tsx
'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'

type Post = { id: number; title: string }

export default function RealtimePosts() {
  const [posts, setPosts] = useState<Post[]>([])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('posts')
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts' },
        (payload) => setPosts(prev => [payload.new as Post, ...prev])
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  return <ul>{posts.map(post => <li key={post.id}>{post.title}</li>)}</ul>
}
```

구독이 연결됐는데 이벤트가 오지 않으면 publication과 RLS의 select 정책을 확인한다. 읽을 권한이 없는 행의 INSERT와 UPDATE는 전달되지 않는다. DELETE 이벤트에는 RLS가 적용되지 않는다.

변경 하나마다 구독자별로 권한을 확인하므로 구독자가 많아지면 데이터베이스 부하도 늘어난다. Supabase 문서는 규모가 커지면 Broadcast 방식을 쓰라고 권한다.

## 파일 업로드

```typescript
const uploadFile = async (file: File) => {
  const supabase = createClient()
  const { data, error } = await supabase.storage
    .from('uploads')
    .upload(`${Date.now()}_${file.name}`, file)
  
  if (error) throw error
  return data
}
```

`uploads` 버킷을 먼저 만들어야 하고, 업로드도 `storage.objects` 테이블의 RLS 정책으로 허용해야 한다.

## Vercel 배포

1. GitHub에 코드를 푸시한다.
2. [Vercel](https://vercel.com)에서 저장소를 Import한다.
3. `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 환경 변수에 추가하고 배포한다.
4. Supabase의 인증 설정에서 Site URL과 Redirect URL에 배포 도메인을 추가한다. 빠뜨리면 로그인한 뒤 로컬 주소로 돌아갈 수 있다.

배포 전에는 모든 테이블에 RLS가 켜져 있는지, service role key가 클라이언트 코드에 들어가지 않았는지 확인한다.

## 관련 리소스

템플릿을 먼저 실행해 보고 필요한 부분만 가져오는 방법이 가장 효율적이었고, 공식 문서보다 템플릿 코드를 직접 보는 편이 더 도움이 됐다. [[Hostit README|Hostit 프로젝트]]도 이 조합으로 빠르게 개발할 수 있었다.

- [Supabase NextJS 퀵스타트](https://supabase.com/docs/guides/getting-started/quickstarts/nextjs)
- [Supabase 유튜브 튜토리얼](https://www.youtube.com/watch?v=WdA6b0jPNv4&list=PL5S4mPUpp4OtMhpnp93EFSo42iQ40XjbF&index=4)
- [Supabase CLI](https://github.com/supabase/cli): 타입 생성과 마이그레이션
