---
title: GCP VM과 VS Code SSH 연결 설정 가이드
date: 2024-09-23
tags:
- gcp
- vscode
- ssh
- cloud
- remote-development
- google-cloud
draft: false
enableToc: true
description: "SSH 키를 만들어 GCP VM에 등록하고 터미널과 VS Code Remote-SSH로 접속하는 방법"
summary: "로컬에서 ssh-keygen으로 키를 만들고, 공개 키를 GCP VM의 메타데이터에 등록한 뒤 터미널과 VS Code에서 접속하는 과정을 설명한다. 개인 키의 권한과 passphrase, OS Login 사용 여부처럼 접속 실패나 보안 문제로 이어지는 점도 함께 적는다."
published: 2024-09-23
modified: 2026-12-26
---
GCP VM에 VS Code로 접속하려면 로컬에서 SSH 키를 만들고, 공개 키를 VM에 등록한 뒤, SSH config에 접속 정보를 적으면 된다. 이 글은 [인스턴스 메타데이터에 키를 등록하는 방식](https://cloud.google.com/compute/docs/instances/ssh#third-party-tools)을 다룬다. 프로젝트나 VM에 OS Login이 켜져 있으면 메타데이터의 키가 무시되므로 [OS Login](https://cloud.google.com/compute/docs/oslogin) 방식으로 등록해야 한다.

## SSH 키 페어 생성

명령과 변수 설명은 [Google Cloud 공식 문서](https://cloud.google.com/compute/docs/connect/create-ssh-keys#console)를 옮긴 것이다.

### Mac/Linux

```shell
ssh-keygen -t rsa -f ~/.ssh/KEY_FILENAME -C USERNAME
```

### Windows

```shell
ssh-keygen -t rsa -f C:\Users\WINDOWS_USER\.ssh\KEY_FILENAME -C USERNAME
```

- `KEY_FILENAME`: SSH 키 파일의 이름. `my-ssh-key`로 지정하면 개인 키 `my-ssh-key`와 공개 키 `my-ssh-key.pub`이 만들어진다.
- `USERNAME`: VM에서 쓸 사용자 이름. `cloudysanfrancisco`나 `cloudysanfrancisco_gmail_com` 같은 형식이다. Linux VM에서는 root 로그인을 허용하도록 구성하지 않는 한 `root`를 쓸 수 없다([root 사용자로 VM에 연결하기](https://cloud.google.com/compute/docs/connect/root-ssh)). Active Directory(AD)를 쓰는 Windows VM에서는 앞에 `DOMAIN\` 형식으로 도메인을 붙인다. `ad.example.com` AD의 `cloudysanfrancisco` 사용자라면 `example\cloudysanfrancisco`이다.

Mac과 Linux에서는 개인 키가 `~/.ssh/KEY_FILENAME`에, 공개 키가 `~/.ssh/KEY_FILENAME.pub`에 저장된다.

이 글에서는 `KEY_FILENAME`을 `podly_gcp_ssh`, `USERNAME`을 `syshin0116`으로 했다.

```shell
ssh-keygen -t rsa -f ~/.ssh/podly_gcp_ssh -C syshin0116
```

![ssh-keygen이 passphrase를 묻는 터미널](https://i.imgur.com/wdkdzoL.png)

passphrase는 개인 키를 암호화하는 추가 비밀번호이다. 당시에는 귀찮아서 비워 두고 넘어갔지만, 비워 두면 키 파일을 얻은 사람이 바로 서버에 접속할 수 있다. 설정해 두고 `ssh-agent`에 등록하면 매번 입력하지 않아도 된다.

![키 페어 생성이 끝난 터미널](https://i.imgur.com/jUERlTx.png)

`~/.ssh` 폴더를 확인하면 지정한 이름으로 파일이 만들어져 있다.

![~/.ssh 폴더에 만들어진 개인 키와 공개 키](https://i.imgur.com/R631NQ1.png)

## GCP VM에 공개 키 등록

GCP Console에서 VM을 선택한다.

![Compute Engine의 VM 인스턴스 목록](assets/gcp-vm-list.png)

상단의 수정을 누른다.

![VM 상세 화면 상단의 EDIT 버튼](https://i.imgur.com/tkdMV2q.png)

SSH Keys 항목에 공개 키(`파일명.pub`)의 내용을 붙여 넣고 저장한다. `.pub`이 없는 개인 키는 등록하거나 공유하지 않는다.

![공개 키 파일의 내용을 출력한 터미널](https://i.imgur.com/JNsPxA1.png)

![VM의 SSH Keys 항목에 공개 키를 등록한 화면](https://i.imgur.com/NKVpVh0.png)

## 터미널에서 접속 확인

먼저 키 파일의 권한을 설정한다.

```shell
chmod 600 /Users/syshin/.ssh/podly_gcp_ssh
chmod 600 /Users/syshin/.ssh/podly_gcp_ssh.pub
```

개인 키에는 이 설정이 필요하다. 다른 사용자가 읽을 수 있는 개인 키는 [`ssh`가 무시한다](https://man.openbsd.org/ssh). `ssh-keygen`으로 만든 개인 키는 처음부터 본인만 읽을 수 있으므로, 파일을 옮기거나 복사해 권한이 바뀌었을 때 실행하면 된다. 공개 키는 비밀이 아니어서 꼭 `600`일 필요는 없다.

개인 키와 사용자 이름으로 접속한다.

```shell
ssh -i PATH_TO_PRIVATE_KEY USERNAME@EXTERNAL_IP
```

```shell
ssh -i /Users/syshin/.ssh/podly_gcp_ssh syshin0116@EXTERNAL_IP
```

![SSH로 VM에 접속한 터미널](assets/gcp-ssh-terminal.png)

접속이 `timeout`으로 실패하면 VM의 외부 IP와 22 포트를 허용하는 방화벽 규칙을 확인한다. 이때 출발지를 `0.0.0.0/0`으로 열지 말고 내 IP로 제한한다. 외부 IP를 쓰지 않으려면 [IAP 터널](https://cloud.google.com/compute/docs/connect/ssh-using-iap)로 접속할 수 있다.

## VS Code에서 접속

[Remote-SSH 확장](https://code.visualstudio.com/docs/remote/ssh)을 설치하고, 명령 팔레트에서 `Remote-SSH: Open SSH Configuration File...`을 실행한다.

![명령 팔레트에서 SSH 설정 파일을 여는 화면](assets/vscode-ssh-config-command.png)

config 예시:

```
Host Podly
    HostName EXTERNAL_IP
    IdentityFile /Users/syshin/.ssh/podly_gcp_ssh
    User syshin0116
```

Remote Explorer에서 `Podly`를 선택하면 VM에 연결되고, 원격 폴더를 열어 작업할 수 있다.

![VS Code가 Podly 호스트에 연결된 화면](https://i.imgur.com/NuuzBzW.png)

![VS Code에서 VM의 폴더를 연 화면](https://i.imgur.com/uoUFpf1.png)
