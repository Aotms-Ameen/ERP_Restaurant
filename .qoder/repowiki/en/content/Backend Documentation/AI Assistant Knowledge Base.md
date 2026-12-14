# AI Assistant Knowledge Base

<cite>
**Referenced Files in This Document**
- [README.md](file://biryanibox-backend/README.md)
- [aiKnowledge.js](file://biryanibox-backend/services/aiKnowledge.js)
- [BACKEND.md](file://docs/whatsapp-automation/BACKEND.md)
- [FRONTEND.md](file://docs/whatsapp-automation/FRONTEND.md)
- [2026-11-25-agents-design.md](file://whatsappaotms/Docs/superpowers/specs/2026-11-25-agents-design.md)
- [2026-11-25-agents.md](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction
This document explains the AI assistant knowledge base as it exists across three cooperating parts of the repository:

- The restaurant backend’s lightweight, deterministic retrieval layer that splits text into chunks and ranks them by word overlap plus character similarity.
- The WhatsApp automation module’s assistant surface, which currently uses a single inline prompt with stored business facts when no external provider is configured.
- The standalone agent product’s knowledge ingestion pipeline, which extracts documents, splits them into chunks, embeds them, stores vectors, and performs cosine retrieval.

The goal is to make these pieces understandable for both operators and engineers, show how they relate, and identify where retrieval should evolve from keyword overlap toward embeddings without breaking existing behaviour.

## Project Structure
The knowledge-related code spans several directories:

- `biryanibox-backend/services/aiKnowledge.js` — pure JavaScript chunking and ranking used by the restaurant assistant today.
- `docs/whatsapp-automation/BACKEND.md` and `FRONTEND.md` — describe the assistant settings, knowledge field, and the “knowledge-base only” degradation path.
- `whatsappaotms/Docs/superpowers/specs/2026-11-25-agents-design.md` — describes the standalone agent knowledge files.
- `whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md` — contains the implemented `KnowledgeService`, chunking constants, indexing flow, and recovery logic.

```mermaid
graph TB
Operator["Operator"]
Frontend["WhatsApp Automation Frontend<br/>AssistantPane"]
Backend["Restaurant Express API<br/>whatsappAutomation routes"]
Retrieval["aiKnowledge.js<br/>chunk + rank"]
StandaloneAgent["Standalone Agent Product"]
KnowledgeService["KnowledgeService<br/>index / claim / recover"]
Storage["Media storage"]
Database["Postgres"]
Embedding["Embedding provider"]
Operator --> Frontend
Frontend --> Backend
Backend --> Retrieval
Backend --> Database
Operator --> StandaloneAgent
StandaloneAgent --> KnowledgeService
KnowledgeService --> Storage
KnowledgeService --> Database
KnowledgeService --> Embedding
```

**Diagram sources**
- [aiKnowledge.js:1-397](file://biryanibox-backend/services/aiKnowledge.js#L1-L397)
- [BACKEND.md:389-397](file://docs/whatsapp-automation/BACKEND.md#L389-L397)
- [FRONTEND.md:287-301](file://docs/whatsapp-automation/FRONTEND.md#L287-L301)
- [2026-11-25-agents-design.md:503-528](file://whatsappaotms/Docs/superpowers/specs/2026-11-25-agents-design.md#L503-L528)
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

**Section sources**
- [README.md:1-225](file://biryanibox-backend/README.md#L1-L225)
- [BACKEND.md:1-800](file://docs/whatsapp-automation/BACKEND.md#L1-L800)
- [FRONTEND.md:1-649](file://docs/whatsapp-automation/FRONTEND.md#L1-L649)
- [2026-11-25-agents-design.md:503-528](file://whatsappaotms/Docs/superpowers/specs/2026-11-25-agents-design.md#L503-L528)
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

## Core Components
The knowledge base has two distinct implementations:

| Area | Responsibility | Current state |
|---|---|---|
| Restaurant assistant retrieval | Split stored knowledge into chunks, score by word overlap and bigram similarity, return top results | Implemented and tested in pure JavaScript |
| Standalone agent knowledge ingestion | Upload or paste text/files, extract readable content, split into chunks, embed, store vectors, recover stale work | Implemented; runs outside HTTP requests through a runner loop |

Key differences:

- The restaurant implementation is deterministic, fast, and does not require an external embedding model.
- The standalone implementation persists embeddings and supports media extraction, batched embedding calls, retry, and stale recovery.
- Both share similar chunking intent: bounded chunk size, boundary-aware cuts, overlap, and a hard limit on total chunks.

**Section sources**
- [aiKnowledge.js:1-397](file://biryanibox-backend/services/aiKnowledge.js#L1-L397)
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

## Architecture Overview
The assistant can answer in two modes:

1. **Knowledge-base mode** — the assistant reads the workspace’s stored knowledge text, retrieves relevant chunks, and composes a reply.
2. **Provider mode** — when an OpenAI or OpenRouter key is configured, the assistant sends a prompt to the provider. If the provider fails, it degrades back to knowledge-base retrieval.

```mermaid
sequenceDiagram
participant User as "Customer"
participant Inbox as "Inbound handler"
participant Settings as "WhatsAppSettings"
participant Provider as "OpenAI / OpenRouter"
participant Retrieval as "aiKnowledge.js"
participant DB as "Postgres"
User->>Inbox : "Message"
Inbox->>Settings : "Check ai_enabled and auto_reply"
alt Provider configured
Inbox->>Provider : "Ask question"
Provider-->>Inbox : "Reply or error"
alt Success
Inbox-->>User : "Delivered reply"
else Failure
Inbox->>Retrieval : "Fallback to knowledge chunks"
Retrieval->>DB : "Read knowledge rows"
DB-->>Retrieval : "Chunks"
Retrieval-->>Inbox : "Top chunks"
Inbox-->>User : "Degraded reply"
end
else No provider
Inbox->>Retrieval : "Retrieve from knowledge"
Retrieval->>DB : "Read knowledge rows"
DB-->>Retrieval : "Chunks"
Retrieval-->>Inbox : "Top chunks"
Inbox-->>User : "Knowledge-based reply"
end
```

**Diagram sources**
- [BACKEND.md:389-397](file://docs/whatsapp-automation/BACKEND.md#L389-L397)
- [FRONTEND.md:287-301](file://docs/whatsapp-automation/FRONTEND.md#L287-L301)
- [aiKnowledge.js:334-377](file://biryanibox-backend/services/aiKnowledge.js#L334-L377)

## Detailed Component Analysis

### Restaurant Knowledge Retrieval
The restaurant knowledge retrieval module is intentionally small and pure. It normalizes input, splits long text into chunks, scores each chunk against the question, and returns the most relevant results.

Important behaviours:

- Words are lowercased, unaccented, punctuation-free, and folded with shallow suffix rules.
- Stopwords are removed so greetings and common words do not dominate retrieval.
- Text is split at paragraph, sentence, or line boundaries when possible, with overlap so answers spanning a cut survive.
- CSV-like tables are grouped into blocks while preserving page, sheet, heading, and row range metadata.
- Scoring combines exact term presence, partial term presence, and Sørensen–Dice bigram similarity.
- Confidence bands ensure a chunk with more matching terms outranks one found only by character overlap.
- Only the top six ranked chunks reach the answer composer.

```mermaid
flowchart TD
Start(["Question"]) --> Normalize["Squash and tokenize"]
Normalize --> Terms{"Any meaningful terms?"}
Terms --> |No| Empty["Return no chunks"]
Terms --> |Yes| ReadRows["Read knowledge rows"]
ReadRows --> Score["Score each chunk"]
Score --> Filter{"Meets minimum similarity?"}
Filter --> |No| Drop["Drop chunk"]
Filter --> |Yes| Keep["Keep hit"]
Drop --> Next["Next chunk"]
Keep --> Next
Next --> Rank["Rank by confidence"]
Rank --> Top["Take top K"]
Top --> End(["Return chunks"])
Empty --> End
```

**Diagram sources**
- [aiKnowledge.js:58-121](file://biryanibox-backend/services/aiKnowledge.js#L58-L121)
- [aiKnowledge.js:159-188](file://biryanibox-backend/services/aiKnowledge.js#L159-L188)
- [aiKnowledge.js:284-325](file://biryanibox-backend/services/aiKnowledge.js#L284-L325)
- [aiKnowledge.js:334-377](file://biryanibox-backend/services/aiKnowledge.js#L334-L377)

Complexity notes:

- Tokenization and folding are linear in the length of the question and each chunk.
- Bigram similarity is quadratic in the number of unique bigrams per text, but the texts are bounded by chunk size.
- Ranking sorts all hits before slicing the top six, so cost grows with the number of retrieved rows rather than being strictly constant.
- The design trades full-text search precision for predictability and testability.

**Section sources**
- [aiKnowledge.js:1-397](file://biryanibox-backend/services/aiKnowledge.js#L1-L397)

### Standalone Agent Knowledge Ingestion
The standalone agent product treats knowledge as a background job. A source becomes a row, then chunks, then embedded vectors. The HTTP request never owns embedding work.

Key responsibilities:

- Accept text or file sources.
- Enforce a 25 MB source ceiling.
- Store original bytes separately from database rows.
- Extract readable text from supported formats.
- Split text into chunks with token estimates.
- Batch embeddings and write vectors atomically.
- Mark sources ready, failed, or pending.
- Recover stale processing rows.
- Allow manual retry after failure.

```mermaid
classDiagram
class KnowledgeService {
+addText(claims, agentId, dto)
+addFile(claims, agentId, file)
+list(claims, agentId)
+remove(claims, agentId, sourceId)
+retry(claims, agentId, sourceId)
+claim()
+index(sourceId)
+recoverStale()
-agentOf(workspaceId, agentId)
-sourceOf(agentId, sourceId)
-readSource(source)
-fail(sourceId, error)
}
class PrismaService {
+knowledgeSource
+knowledgeChunk
+agent
+$queryRaw
+$transaction
}
class MediaStorage {
+upload(path, buffer, mime)
+download(path)
+remove(paths)
}
class OpenAiProvider {
+embed(texts)
}
class OpenAiMediaExtractor {
+read(params)
}
KnowledgeService --> PrismaService : "persists sources and chunks"
KnowledgeService --> MediaStorage : "reads and writes originals"
KnowledgeService --> OpenAiProvider : "embeds chunks"
KnowledgeService --> OpenAiMediaExtractor : "extracts media text"
```

**Diagram sources**
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

Indexing sequence:

```mermaid
sequenceDiagram
participant Client as "Client"
participant Runner as "AgentsRunner"
participant Service as "KnowledgeService"
participant Storage as "MediaStorage"
participant DB as "Postgres"
participant Provider as "Embedding Provider"
Client->>Service : "Add text or file"
Service->>DB : "Create PENDING source"
Service-->>Client : "Source view"
Runner->>Service : "claim()"
Service->>DB : "Lock oldest PENDING row"
Service-->>Runner : "source id"
Runner->>Service : "index(sourceId)"
Service->>DB : "Load source"
alt File without cached text
Service->>Storage : "Download original"
Storage-->>Service : "Bytes"
Service->>Service : "Extract readable text"
end
Service->>Service : "Split into chunks"
Service->>DB : "Delete old chunks"
Service->>DB : "Create new chunks"
loop Batch embeddings
Service->>Provider : "Embed batch"
Provider-->>Service : "Vectors and tokens"
Service->>DB : "Write vector per chunk"
end
Service->>DB : "Mark READY"
Service-->>Runner : "Done"
```

**Diagram sources**
- [2026-11-25-agents.md:1783-1901](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1783-L1901)

Recovery logic:

- A source stuck in processing beyond a stale threshold is either marked failed or retried once, depending on attempt count.
- Failed sources keep their error message and lose their chunks so a half-indexed result cannot be mistaken for a working index.
- Manual retry resets attempts and clears cached text for file sources so re-extraction happens again.

**Section sources**
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

### Assistant Surface and Degradation
The WhatsApp automation assistant is a pane inside the dashboard. Its current behaviour is deliberately honest about capability:

- Without a provider key, it labels itself as knowledge-base only.
- With a provider key, it can answer through the provider and degrade when needed.
- Business facts are stored in a free-text field capped at 8000 characters.
- A test endpoint answers without sending a real message.

```mermaid
flowchart TD
Start(["Assistant request"]) --> CheckConfig{"Provider configured?"}
CheckConfig --> |No| UseKnowledge["Use stored knowledge"]
CheckConfig --> |Yes| AskProvider["Call provider"]
AskProvider --> ProviderOk{"Provider succeeded?"}
ProviderOk --> |Yes| ReturnProvider["Return provider reply"]
ProviderOk --> |No| UseKnowledge
UseKnowledge --> RankChunks["Rank knowledge chunks"]
RankChunks --> Compose["Compose reply"]
Compose --> ReturnKnowledge["Return knowledge reply"]
```

**Diagram sources**
- [FRONTEND.md:287-301](file://docs/whatsapp-automation/FRONTEND.md#L287-L301)
- [BACKEND.md:389-397](file://docs/whatsapp-automation/BACKEND.md#L389-L397)

**Section sources**
- [FRONTEND.md:287-301](file://docs/whatsapp-automation/FRONTEND.md#L287-L301)
- [BACKEND.md:389-397](file://docs/whatsapp-automation/BACKEND.md#L389-L397)

## Dependency Analysis
The knowledge subsystem depends on different layers depending on which product is involved.

```mermaid
graph LR
AssistantUI["Assistant UI"]
WhatsAppAPI["WhatsApp API"]
RestaurantRetrieval["aiKnowledge.js"]
StandaloneController["Agent Controller"]
KnowledgeService["KnowledgeService"]
Postgres["Postgres"]
Storage["Object Storage"]
Embedding["Embedding Provider"]
AssistantUI --> WhatsAppAPI
WhatsAppAPI --> RestaurantRetrieval
WhatsAppAPI --> Postgres
StandaloneController --> KnowledgeService
KnowledgeService --> Postgres
KnowledgeService --> Storage
KnowledgeService --> Embedding
```

**Diagram sources**
- [aiKnowledge.js:1-397](file://biryanibox-backend/services/aiKnowledge.js#L1-L397)
- [2026-11-25-agents-design.md:503-528](file://whatsappaotms/Docs/superpowers/specs/2026-11-25-agents-design.md#L503-L528)
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

Coupling observations:

- The restaurant retrieval module has no runtime dependency on databases or networks; it is imported and composed by higher layers.
- The standalone knowledge service depends on Prisma, object storage, and an embedding provider.
- The WhatsApp automation module owns assistant settings and degradation, but the restaurant retrieval layer is separate from the standalone ingestion pipeline.

**Section sources**
- [aiKnowledge.js:1-397](file://biryanibox-backend/services/aiKnowledge.js#L1-L397)
- [2026-11-25-agents-design.md:503-528](file://whatsappaotms/Docs/superpowers/specs/2026-11-25-agents-design.md#L503-L528)
- [2026-11-25-agents.md:1561-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1561-L1988)

## Performance Considerations
Current performance characteristics:

- Restaurant retrieval is fast because it is pure JavaScript over a small set of knowledge rows.
- Chunk splitting avoids surrogate boundary problems and prefers natural boundaries.
- Bigram similarity is bounded by chunk size, but sorting all hits before taking the top six means cost grows with the number of rows returned.
- The standalone indexer batches embeddings and never blocks an HTTP request.
- Stale recovery prevents dead processes from holding locks forever.
- The WhatsApp automation documentation notes that ninety-day analytics aggregate raw messages at request time; knowledge retrieval is smaller in scope but still benefits from caching if the knowledge set grows.

Recommendations:

- Cache ranked chunks for repeated questions when the underlying knowledge has not changed.
- Add query-level metrics for chunk count, similarity distribution, and fallback rate.
- Keep the restaurant retrieval deterministic while adding optional embedding retrieval behind a feature flag.
- Avoid replacing the restaurant retrieval entirely until citation quality and operator expectations are measured.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and their likely causes:

| Symptom | Likely cause | Where to look |
|---|---|---|
| Assistant says knowledge-base only | No provider key configured | Assistant settings and frontend provider block |
| Assistant answers vaguely | Question has few meaningful terms or knowledge lacks keywords | Question normalization and knowledge text |
| Long documents produce many chunks | Chunk limit reached | Chunking constants and maximum chunk count |
| File upload fails immediately | Source exceeds 25 MB | File size check before storage |
| Indexing stops mid-way | Process died while processing | Stale recovery and attempt counter |
| Retry produces the same failure | Extraction or embedding provider error persisted | Failed status and error message |
| Reply falls back unexpectedly | Provider call failed | Degradation path and provider logs |

Operational checks:

- Verify the assistant settings include a non-empty knowledge field when relying on knowledge-only mode.
- Confirm file uploads stay under the documented size limit.
- Inspect failed sources for human-readable errors before retrying.
- Watch stale processing rows and confirm recovery marks them appropriately.
- Test provider configuration with the assistant test endpoint before enabling live replies.

**Section sources**
- [FRONTEND.md:287-301](file://docs/whatsapp-automation/FRONTEND.md#L287-L301)
- [2026-11-25-agents.md:1937-1988](file://whatsappaotms/Docs/superpowers/plans/2026-11-25-agents.md#L1937-L1988)

## Conclusion
The AI assistant knowledge base currently has two complementary paths:

- A simple, deterministic restaurant retrieval layer that works well for a small knowledge set and needs no external model.
- A robust standalone ingestion pipeline that turns files and notes into indexed, embeddable chunks with retry and recovery.

The safest evolution is to add embedding-backed retrieval alongside the existing keyword system, preserve citations, expose a clear degradation path, and measure whether semantic search improves accuracy without increasing latency or cost. Until then, the knowledge field remains the primary training surface, and the assistant should continue to be honest about whether it is answering from keywords, providers, or both.