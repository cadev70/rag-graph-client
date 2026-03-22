---
inclusion: always
---

# Product Steering

## Purpose

RAG Graph Client is a React frontend for a Retrieval-Augmented Generation (RAG) system. It enables users to chat with an AI assistant that answers questions grounded in an organization's document knowledge base. Admins manage the knowledge base by uploading, editing, tagging, and deleting documents.

## Core Capabilities

- **Chat**: Send queries to the AI agent; receive streamed responses with source citations. Sessions are persisted and listed in a sidebar. Sources link to a Document Viewer panel.
- **Document Management**: Upload documents (PDF, Markdown, HTML, plain text), create Markdown documents inline, edit Markdown in-place, assign tags, delete documents.
- **Document Viewer**: Side panel (desktop) or modal (mobile) that renders documents inline. Supports expand/collapse, download, and Markdown editing with discard-guard dialogs.
- **Role-based Access**: `admin` role unlocks document management actions (upload, create, edit, delete, tag). `user` role is read-only.

## Value

Provides a self-contained, branded chat + knowledge-base UI that wraps a RAG backend API, letting organizations query internal documents through a conversational interface.
