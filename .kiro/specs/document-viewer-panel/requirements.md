# Requirements Document

## Project Description (Input)
rag server has a new endpoint to get document. Create a right area for document content display. Its width is equal to the width of message list area on desktop view. The document display area can be expand to full width while message list are will be hidden. A full page or dialog for document disply on mobile view. Once user click the source file label in the response message, document will be displayed inline in document diplay are. Accept PDF, MD, HTML, TXT for inline and download, otherwise download only.

## Introduction

This document defines the requirements for the Document Viewer Panel — a new UI region in the RAG Graph Client that displays document content retrieved from the RAG server. When a user clicks a source file citation in an assistant response, the document is fetched and rendered inline (PDF, MD, HTML, TXT) or offered for download (all other formats). On desktop the panel occupies a right-side column equal in width to the message list, with an optional full-width expand mode. On mobile the document is shown in a full-page view or modal dialog.

## Requirements

### Requirement 1: Document Viewer Panel Layout (Desktop)
**Objective:** As a user, I want a dedicated right-side panel for viewing documents on desktop, so that I can read source documents alongside the conversation without leaving the page.

#### Acceptance Criteria
1. The Document Viewer Panel shall occupy the right portion of the main content area, with a width equal to the width of the message list (ChatPanel) area on desktop viewports (md breakpoint and above).
2. The Document Viewer Panel shall be hidden by default and only appear when a document is opened.
3. When the Document Viewer Panel is visible, the main content area shall split into two equal-width columns: message list on the left and document viewer on the right.
4. The Document Viewer Panel shall provide a collapse/close button that hides the panel and restores the message list to full width.
5. While the Document Viewer Panel is visible, the Document Viewer Panel shall provide an expand button that switches the layout to full-width document view with the message list hidden.
6. When the Document Viewer Panel is in expanded (full-width) mode, the Document Viewer Panel shall provide a collapse button that restores the split-column layout.
7. The Document Viewer Panel shall remain visible and preserve the currently displayed document when the user scrolls the message list.

### Requirement 2: Document Viewer Panel — Mobile Behavior
**Objective:** As a mobile user, I want to view documents without losing my chat context, so that I can read source documents in a comfortable full-screen or overlay experience.

#### Acceptance Criteria
1. When a user opens a document on a mobile viewport (below md breakpoint), the Document Viewer Panel shall display the document in a full-page view or modal dialog that overlays the chat interface.
2. The mobile document view shall provide a close button that dismisses the overlay and returns the user to the chat view.
3. The mobile document view shall display the document filename as a title in the header.
4. While the mobile document overlay is open, the Document Viewer Panel shall prevent interaction with the underlying chat interface.

### Requirement 3: Source Citation Click Interaction
**Objective:** As a user, I want to click a source file label in an assistant response to open the corresponding document, so that I can immediately inspect the retrieved source content.

#### Acceptance Criteria
1. When a user clicks a source file label (filename) in the SourceCitations component, the Document Viewer Panel shall fetch and display the corresponding document.
2. When a user clicks a source file label for a document that is already displayed, the Document Viewer Panel shall scroll to the top of the document without re-fetching.
3. When a user clicks a different source file label while a document is already displayed, the Document Viewer Panel shall replace the current document with the newly requested document.
4. While a document is being fetched, the Document Viewer Panel shall display a loading indicator in place of document content.
5. If the document fetch fails, the Document Viewer Panel shall display an inline error message with the option to retry.
6. The source file label in SourceCitations shall display a visual affordance (e.g., cursor pointer, hover underline) indicating it is clickable.

### Requirement 4: Document Fetching from RAG Server
**Objective:** As a developer, I want the client to fetch document content via the RAG server's document endpoint, so that document display is backed by the authoritative server data.

#### Acceptance Criteria
1. When a document is requested, the Document Viewer Panel shall call the RAG server's document retrieval endpoint using the document's `doc_id`.
2. The document API client shall use the existing authenticated `apiClient` base (Bearer token, base URL from `VITE_API_BASE_URL`).
3. When the server returns a 404 for a requested document, the Document Viewer Panel shall display a "Document not found" message.
4. If the document fetch returns an HTTP error other than 404, the Document Viewer Panel shall display a generic error message and log the error details.
5. The document fetch shall be cancellable — if the user closes the panel or requests a different document before the fetch completes, the in-flight request shall be aborted.

### Requirement 5: Inline Document Rendering — Markdown (MD)
**Objective:** As a user, I want Markdown documents rendered as formatted HTML, so that I can read structured content clearly.

#### Acceptance Criteria
1. When a document with a `.md` or `.markdown` extension is opened, the Document Viewer Panel shall render the content using the existing `react-markdown` renderer with `rehype-highlight` syntax highlighting.
2. The Document Viewer Panel shall apply typography styling consistent with the existing markdown rendering in MessageBubble.
3. While rendering Markdown, the Document Viewer Panel shall sanitize the content to prevent XSS.

### Requirement 6: Inline Document Rendering — PDF
**Objective:** As a user, I want PDF documents rendered inline, so that I can read them without downloading or leaving the interface.

#### Acceptance Criteria
1. When a document with a `.pdf` extension is opened, the Document Viewer Panel shall render the PDF inline within the panel.
2. The PDF viewer shall support page navigation (previous/next page) and display the current page number and total page count.
3. The Document Viewer Panel shall provide a download button for the currently displayed PDF.
4. If the PDF cannot be rendered inline (e.g., browser restriction), the Document Viewer Panel shall fall back to displaying a download prompt.

### Requirement 7: Inline Document Rendering — HTML
**Objective:** As a user, I want HTML documents rendered inline in a sandboxed environment, so that I can view formatted web content safely.

#### Acceptance Criteria
1. When a document with a `.html` or `.htm` extension is opened, the Document Viewer Panel shall render the HTML content in a sandboxed `<iframe>` or equivalent isolation.
2. The HTML sandbox shall prevent execution of scripts and disallow external network requests from the rendered content.
3. The Document Viewer Panel shall provide a download button for the currently displayed HTML document.

### Requirement 8: Inline Document Rendering — Plain Text (TXT)
**Objective:** As a user, I want plain text documents displayed with preserved whitespace and line breaks, so that I can read unformatted content accurately.

#### Acceptance Criteria
1. When a document with a `.txt` extension is opened, the Document Viewer Panel shall display the content as preformatted text with whitespace and line breaks preserved.
2. The Document Viewer Panel shall wrap long lines to fit within the panel width without horizontal scrolling.
3. The Document Viewer Panel shall provide a download button for the currently displayed TXT document.

### Requirement 9: Download-Only Documents
**Objective:** As a user, I want unsupported document formats to be offered for download, so that I can still access source documents regardless of format.

#### Acceptance Criteria
1. When a user clicks a source file label for a document with an extension other than `.pdf`, `.md`, `.markdown`, `.html`, `.htm`, or `.txt`, the Document Viewer Panel shall not attempt inline rendering.
2. When a download-only document is requested, the Document Viewer Panel shall display a notice indicating that inline preview is not available and provide a prominent download button.
3. When the user clicks the download button for any document, the Document Viewer Panel shall initiate a browser file download using the document's original filename.
4. The Document Viewer Panel shall display the file extension and file size (if available from the server) alongside the download prompt.

### Requirement 10: Document Viewer Panel Header & Navigation
**Objective:** As a user, I want a clear header in the document viewer with document metadata and navigation controls, so that I can identify and manage the displayed document.

#### Acceptance Criteria
1. The Document Viewer Panel shall display the document filename in the panel header at all times while a document is open.
2. The Document Viewer Panel shall provide a close/dismiss button in the header that closes the panel and clears the displayed document.
3. The Document Viewer Panel header shall include an expand/collapse toggle button on desktop viewports.
4. The Document Viewer Panel shall display a download button in the header for all document types (inline and download-only).
5. While the Document Viewer Panel displays a document, the Document Viewer Panel shall indicate which source citation is currently active (e.g., highlighted state on the citation label).
