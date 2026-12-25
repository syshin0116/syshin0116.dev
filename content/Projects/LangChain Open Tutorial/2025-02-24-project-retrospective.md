---
title: LangChain Open Tutorial Project Retrospective (English)
date: 2025-02-27
tags:
- langchain
- open-tutorial
- retrospective
- open-source
- collaboration
- english
draft: false
enableToc: true
description: "A look back at about seven weeks of contributing three tutorials to the LangChain Open Tutorial open-source project (English version)."
summary: "A retrospective of about seven weeks contributing to TeddyNote's LangChain Open Tutorial, a project that passed 2,000 commits. I reviewed and translated the LlamaParse tutorial, then wrote two new ones on conversation memory management and CoT-based web search. It covers what I learned about document parsing, memory, asynchronous search, LangGraph, and open-source collaboration."
published: 2025-02-27
modified: 2026-12-26
---
I heard that TeddyNote, a YouTuber I follow, was recruiting contributors for a LangChain open-source tutorial on Retrieval-Augmented Generation (RAG), a topic I was particularly interested in. It was a chance to contribute to a subject I care about, not just to follow along as a fan. It was also my first time joining a large open-source project and working with many contributors, so I was even more eager to take part.

The contribution period lasted about seven weeks, and the project passed 2,000 commits. In the first week, all contributors reviewed and translated existing tutorials. After that I spent my time on new tutorials, where I was responsible for both the structure and the code.

- GitBook: [The LangChain Open Tutorial for Everyone](https://langchain-opentutorial.gitbook.io/langchain-opentutorial)
- GitHub: [LangChain-OpenTutorial](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial)
- Korean version of this post: [[2025-02-24-retrospective|LangChain Open Tutorial 프로젝트 회고록]]

| Tutorial | My work | Source |
|---|---|---|
| LlamaParse | Review and translation | [GitBook](https://langchain-opentutorial.gitbook.io/langchain-opentutorial/06-documentloader/12-llamaparse), [GitHub](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/06-DocumentLoader/12-LlamaParse.ipynb), [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/06-DocumentLoader/12-LlamaParse.ipynb) |
| Conversation Memory Management System | New | [GitBook](https://langchain-opentutorial.gitbook.io/langchain-opentutorial/19-cookbook/05-aimemorymanagementsystem/09-conversationmemorymanagementsystem), [GitHub](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/05-AIMemoryManagementSystem/09-ConversationMemoryManagementSystem.ipynb), [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/05-AIMemoryManagementSystem/09-ConversationMemoryManagementSystem.ipynb) |
| CoT-Based Smart Web Search | New | [GitHub](https://github.com/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/07-Agent/15-CoT-basedSmartWebSearch.ipynb), [Colab](https://colab.research.google.com/github/LangChain-OpenTutorial/LangChain-OpenTutorial/blob/main/19-Cookbook/07-Agent/15-CoT-basedSmartWebSearch.ipynb) |

## LlamaParse

This was the first tutorial I worked on, and it was closer to reviewing and translating an existing tutorial than creating new content. It was less exciting than the later projects, but it was good hands-on practice in writing tutorials and learning the workflow of a large project.

The tutorial covers document parsing with LlamaParse, a service from LlamaIndex. It accepts PDF, Word, PowerPoint, and Excel files, takes natural language instructions for the output, and can extract images and tables.

### What it covers

- Basic parsing: load a PDF with LlamaParse and convert it into LangChain document objects. LlamaParse keeps the document structure, so the result is cleaner than plain text extraction.
- Multimodal parsing: use models such as OpenAI's GPT-4o to read images, tables, and graphs.
- Custom instructions: use natural language to extract only summaries or filter specific sections.
- Detailed settings: try OCR-based text extraction from images, JSON output, and other options.

### Lessons learned

Traditional document parsing mostly meant extracting text. LlamaParse also considers the position, context, and meaning of the content, which should help LLMs understand documents better.

The ability to analyze tables, diagrams, and highlighted text in PDFs and image-based documents was particularly impressive. I expect multimodal AI to move beyond text extraction and make more use of visual elements.

Extracting data with natural language instead of complex code was useful, but complex output formats still need post-processing.

## Conversation Memory Management System

This tutorial builds a memory management system for an AI chatbot with LangGraph. The goal was to help the chatbot keep context across a conversation and respond more naturally by storing, retrieving, and updating memory. Many chatbots respond only to the immediate input; managing memory makes the conversation more contextual and personal.

### What it covers

- `Configuration` class: sets `user_id`, the model, and other runtime parameters so that each conversation has its own context.
- `upsert_memory`: stores or updates user data.
- `store_memory`: runs the tool calls requested by the model and saves the results to memory.
- `call_model`: retrieves memories and calls the LLM with the conversation context.
- StateGraph: links `call_model` and `store_memory` so that memory is updated during the conversation.
- Checkpointer: saves conversation state so that an earlier state can be restored.

### Lessons learned

The more refined the memory storage became, the more natural and user-friendly the responses were.

Storing too much memory can degrade search performance and increase costs, so memory needs to be managed.

LangGraph exceeded my expectations. StateGraph made state management more flexible and intuitive, and I think it suits workflow automation as well as chatbots.

## CoT-Based Smart Web Search

This tutorial builds a web search system based on Chain-of-Thought (CoT). It uses a Plan-and-Execute QA design to break complex queries into steps and processes them in the order search → extraction → inference → response generation.

### Lessons learned

Planning a search strategy and then executing it proved more effective than simple keyword searches.

Running multiple search queries at the same time significantly improved speed, but additional filtering logic was needed to remove noise.

Using LangGraph to automate the flow from search to response was more useful than I expected.

## Final thoughts

Beyond LangChain and RAG, I gained experience collaborating on an open-source project. In the peer review sessions I learned how other contributors approached the same problems and picked up new technical ideas.

Working on a large project also taught me about collaboration, documentation, and open-source contribution workflows. It was a richer experience than I had anticipated, and it has motivated me to keep contributing to open source.
