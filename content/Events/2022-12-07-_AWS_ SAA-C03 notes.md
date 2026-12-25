---
title: Architect Associate Certification SAA-C03 Notes
date: 2022-12-07 16:50:23 +0900
tags:
- AWS
- Architect-Associate
- SAA-C03
- cloud
draft: false
enableToc: true
description: "AWS Solutions Architect Associate(SAA-C03) 강의 노트: 리전과 가용 영역, IAM과 AWS CLI 등 주요 서비스 정리"
summary: "AWS Solutions Architect Associate(SAA-C03) 강의 노트이다. 다루는 서비스 목록, 리전을 고르는 기준과 가용 영역, IAM 사용자와 그룹, 권한 정책, 계정 별칭을 정리했다."
published: 2022-12-07 16:50:23 +0900
modified: 2026-12-26
categories:
- AWS
- Architect-Associate
---
# Architect Associate Certification SAA-C03 Notes

AWS: Amazon Web Services

Services covered in this course:

* EC2
* ECR
* ECS
* Elastic Beanstalk
* Lambda
* Auto Scaling
* IAM
* KMS
* S3
* SES
* RDS
* Aurora
* DynamoDB
* ElastiCache
* SQS
* SNS
* Step Functions
* CloudWatch
* CloudFormation
* CloudTrail
* API Gateway
* Elastic Load Balancing
* CloudFront
* Kinesis
* Route 53

### How to choose an AWS Region?

Question: If you need to launch a new application, where should you do it?

1. Compliance with data governance and legal requirements:
	* ex) if you don't want your data to leave a specific region
2. Proximity to customers(close to target users):
	* reduced latency
3. Available Services within a region:
	* new services and new features aren't available in every Region
4. Pricing: 
	* pricing varies region to region and is transparent in the service pricing page

### AWS Availability Zones

* Each region has multiple AZ(availability zones) example:
	* ap-southeast-2a
	* ap-southeast-2b

Each availability zone(AZ):

* is one or more discrete data centers with redundant power, networking, and connectivity
* is separate from each other -> isolated from disasters
* is connected with high bandwidth, ultra-low latency networking


## IAM & AWS CLI
### IAM: Users & Groups

* IAM : Identity and Access Management, Global service
* Root account : created by default, shouldn't be used or shared
* Users are people within your organization, and can be grouped
* Groups can only contain users, not other groups
* Users don't have to belong to a group
* Users can belong to multiple groups

<img width="722" alt="image" src="https://user-images.githubusercontent.com/99532836/206182859-b503470c-8d5b-4b25-ae36-36702cedfab7.png">

### IAM: Permissions
* Users or Groups can be assigned JSON documents called policies(defines permissions of users)

<img width="431" alt="image" src="https://user-images.githubusercontent.com/99532836/206183704-42b5d5c5-8afd-4a18-9e93-261f8b9d4c78.png">

Organizing Users:
* best not to use Root id (security reasons)
* instead, create a group called admin with all permissions and create a user in it

Account Alias: an account nickname user can create

* once created, sign-in url is created below

![AWS 계정 ID, 별칭, IAM 사용자 로그인 주소가 나오는 화면](assets/aws-account-alias.png)

![별칭으로 접속한 IAM 사용자 로그인 화면](assets/aws-iam-sign-in.png)

### IAM Policies inheritance
