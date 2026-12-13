# Interactive Bot Conversation Testing

<cite>
**Referenced Files in This Document**
- [botFlow.js](file://biryanibox-backend/services/botFlow.js)
- [model.js](file://biryanibox-frontend/src/features/chatbots/model.js)
- [bot-chat.jsx](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx)
- [card-preview.jsx](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx)
- [chatbots-pane.jsx](file://biryanibox-frontend/src/features/chatbots/chatbots-pane.jsx)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [README.md (WhatsApp Automation)](file://docs/whatsapp-automation/README.md)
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
This document explains how the interactive bot conversation testing feature works inside the Biryani Box ERP’s WhatsApp Automation module. It focuses on the owner-facing “Try the conversation” experience that lets an operator type messages as a customer would and see exactly what the draft flow would send, without any network call or message leaving the dashboard. The tester mirrors the backend’s matching logic so the preview is trustworthy: whole-word trigger matching, first-match precedence, disabled rules ignored, and deleted cards treated as unavailable.

The goal is to make it easy to validate card flows, keyword rules, button actions, hand-off behavior, and fallbacks before saving or sending anything live.

## Project Structure
The interactive tester spans two layers:

- Backend rule engine: `services/botFlow.js` defines the authoritative flow shape, validation, trigger matching, tap routing, and reply resolution.
- Frontend model and UI: `features/chatbots/model.js` mirrors constants and matching helpers used by the builder and tester; `components/bot-chat.jsx` renders the conversation thread and applies the same matching; `components/card-preview.jsx` shows one card exactly as WhatsApp would render it.

```mermaid
graph TB
subgraph "Frontend"
pane["ChatBotsPane<br/>chatbots-pane.jsx"]
chat["BotChat<br/>bot-chat.jsx"]
model["Model helpers<br/>model.js"]
preview["Card preview<br/>card-preview.jsx"]
end
subgraph "Backend"
flow["Bot flow engine<br/>services/botFlow.js"]
routes["Automation routes<br/>routes/whatsappAutomation.js"]
service["Graph + AI service<br/>services/whatsappService.js"]
end
pane --> chat
chat --> model
chat --> preview
pane --> routes
routes --> flow
routes --> service
```

**Diagram sources**
- [chatbots-pane.jsx](file://biryanibox-frontend/src/features/chatbots/chatbots-pane.jsx)
- [bot-chat.jsx](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx)
- [model.js](file://biryanibox-frontend/src/features/chatbots/model.js)
- [card-preview.jsx](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx)
- [botFlow.js](file://biryanibox-backend/services/botFlow.js)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)

**Section sources**
- [README.md (WhatsApp Automation):21-50](file://docs/whatsapp-automation/README.md#L21-L50)

## Core Components
- Bot flow engine (`services/botFlow.js`)
  - Defines the flow data structure: cards, buttons, files, images, rules, entry/return cards, handoff message.
  - Validates card/button/rule limits and cross-references.
  - Matches triggers using normalized whole words with first-match semantics.
  - Resolves taps by id, number, or label against the current card.
  - Produces outcomes: show a card, show multiple cards, say text, open a link, or hand off to a person.

- Frontend model (`features/chatbots/model.js`)
  - Mirrors backend limits and normalization for the builder and tester.
  - Exposes `ruleReply`, `wordsOf`, `matchesTrigger`, `shownButtons`, and helpers for action summaries and rendering notes.

- Conversation tester (`components/bot-chat.jsx`)
  - Renders a WhatsApp-like thread.
  - Applies the greeting once per new contact.
  - Routes typed input to the last shown card’s buttons when possible, then falls back to `ruleReply`.
  - Executes button actions locally: cards, multi-card runs, fixed text, links, and hand-off.
  - Pauses the bot after hand-off until a human replies.

- Card preview (`components/card-preview.jsx`)
  - Shows one card exactly as WhatsApp would: reply buttons, list, bulleted options, numbered text, files, and image header.
  - Provides a `shapeNote` summary describing which Meta format will be used.

**Section sources**
- [botFlow.js:1-698](file://biryanibox-backend/services/botFlow.js#L1-L698)
- [model.js:1-283](file://biryanibox-frontend/src/features/chatbots/model.js#L1-L283)
- [bot-chat.jsx:1-266](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx#L1-L266)
- [card-preview.jsx:1-344](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx#L1-L344)

## Architecture Overview
The tester is intentionally offline. It does not call the API while typing. Instead, it uses the same deterministic logic the backend uses to answer a real inbound message. This guarantees that what you see in the dashboard matches what a customer receives.

```mermaid
sequenceDiagram
participant Owner as "Owner"
participant Chat as "BotChat<br/>bot-chat.jsx"
participant Model as "Model<br/>model.js"
participant Engine as "Bot Flow Engine<br/>services/botFlow.js"
Owner->>Chat : Type message or tap option
Chat->>Chat : Check paused state and greeting
Chat->>Chat : Try last card's buttons (id / number / label)
alt Button matched
Chat->>Chat : Perform action (card / cards / text / link / handoff)
else No button match
Chat->>Model : ruleReply(flow, message)
Model-->>Chat : { rule, card } or null
alt Rule matched
Chat->>Chat : Push matched card into thread
else No rule matched
Chat->>Chat : Fallback to root card or note
end
end
Note over Chat : Nothing leaves the dashboard
```

**Diagram sources**
- [bot-chat.jsx:82-143](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx#L82-L143)
- [model.js:130-164](file://biryanibox-frontend/src/features/chatbots/model.js#L130-L164)
- [botFlow.js:427-475](file://biryanibox-backend/services/botFlow.js#L427-L475)

## Detailed Component Analysis

### Bot Flow Engine
The backend engine is the source of truth for matching and routing. It normalizes stored JSON defensively, validates structural integrity, and returns clear problems instead of throwing during live replies. Matching is word-based and order-sensitive: the first enabled rule whose triggers appear as whole words wins. Tap routing prefers the stable button id, then numeric selection, then exact label.

Key behaviors:
- Limits: maximum cards, buttons, images, files, body length, and text length.
- Validation: duplicate ids, missing targets, self-pointing buttons, empty multi-card runs, and oversized fields.
- Matching: NFKC normalization, punctuation collapse, padded whole-word search.
- Routing: id-first tap resolution, graceful degradation when a target card disappears.
- Outcomes: card, cards, text, link, handoff, or none.

```mermaid
flowchart TD
Start(["Incoming message"]) --> Normalize["Normalize text to words"]
Normalize --> FindRule{"Enabled rule matches?"}
FindRule --> |Yes| ResolveCard["Resolve reply card"]
ResolveCard --> ValidCard{"Card exists?"}
ValidCard --> |Yes| SendCard["Send matched card"]
ValidCard --> |No| SkipRule["Skip rule"]
FindRule --> |No| TapCheck{"Is this a tap?"}
TapCheck --> |Yes| RouteTap["Route by id → number → label"]
RouteTap --> Action{"Action kind"}
Action --> |card| ShowCard["Show target card"]
Action --> |cards| ShowCards["Show all target cards"]
Action --> |text| SayText["Say fixed text"]
Action --> |link| OpenLink["Open link"]
Action --> |handoff| Handoff["Pause bot, notify team"]
Action --> |none| Fallback["Use root card or note"]
TapCheck --> |No| Fallback
SendCard --> End(["Done"])
ShowCard --> End
ShowCards --> End
SayText --> End
OpenLink --> End
Handoff --> End
Fallback --> End
```

**Diagram sources**
- [botFlow.js:427-475](file://biryanibox-backend/services/botFlow.js#L427-L475)
- [botFlow.js:477-668](file://biryanibox-backend/services/botFlow.js#L477-L668)

**Section sources**
- [botFlow.js:1-698](file://biryanibox-backend/services/botFlow.js#L1-L698)

### Frontend Model
The frontend model duplicates only what the tester needs to behave identically to the server: limits, normalization, trigger matching, and rule resolution. It also provides user-facing helpers such as action summaries and the rendering ladder note.

Important exports:
- `MAX_*` constants aligned with the backend.
- `normalizeFlow` for safe local editing.
- `wordsOf` and `matchesTrigger` for whole-word matching.
- `ruleReply` returning the first matching rule and its card.
- `actionSummary` and `shapeNote` for editor clarity.

**Section sources**
- [model.js:1-283](file://biryanibox-frontend/src/features/chatbots/model.js#L1-L283)

### Conversation Tester
The tester is a React component that simulates a customer thread. It:
- Greets once per new contact if a greeting is configured.
- Prefers matching the last shown card’s buttons by id, number, or label.
- Falls back to `ruleReply` from the model.
- If no rule matches, shows the root card or a helpful note.
- Executes button actions locally: push cards, run multi-card sequences, display fixed text, announce links, or hand off to a human.
- Pauses automatic replies after hand-off until someone replies.

```mermaid
flowchart TD
Input(["User input"]) --> Greeting{"Greeting needed?"}
Greeting --> |Yes| PushGreeting["Push greeting bubble"]
Greeting --> |No| LastCard{"Last card present?"}
PushGreeting --> LastCard
LastCard --> |Yes| MatchButton{"Button matched?"}
MatchButton --> |Yes| Perform["Perform action"]
MatchButton --> |No| RuleMatch{"ruleReply matches?"}
RuleMatch --> |Yes| PushCard["Push matched card"]
RuleMatch --> |No| RootCard{"Root card exists?"}
RootCard --> |Yes| PushRoot["Push root card"]
RootCard --> |No| Note["Push 'no match' note"]
LastCard --> |No| RuleMatch
Perform --> End(["Thread updated"])
PushCard --> End
PushRoot --> End
Note --> End
```

**Diagram sources**
- [bot-chat.jsx:82-143](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx#L82-L143)

**Section sources**
- [bot-chat.jsx:1-266](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx#L1-L266)

### Card Preview
The preview shows one card exactly as WhatsApp would render it. It decides between reply buttons, a list, bulleted options, and numbered text based on the number of visible buttons and the `bulletChoices` flag. It also displays files and image headers, and provides a `shapeNote` explaining the resulting Meta format.

```mermaid
flowchart TD
Card(["Card data"]) --> Buttons["Count visible buttons"]
Buttons --> Shape{"Which shape?"}
Shape --> |0| TextOnly["Plain text card"]
Shape --> |1..3| ReplyButtons["Reply buttons"]
Shape --> |4..10 & not bullets| List["List behind opener"]
Shape --> |>10| Numbered["Numbered text"]
Shape --> |bullets & >3| Bulleted["Bulleted options"]
TextOnly --> Render["Render preview"]
ReplyButtons --> Render
List --> Render
Numbered --> Render
Bulleted --> Render
```

**Diagram sources**
- [card-preview.jsx:135-269](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx#L135-L269)
- [model.js:200-234](file://biryanibox-frontend/src/features/chatbots/model.js#L200-L234)

**Section sources**
- [card-preview.jsx:1-344](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx#L1-L344)
- [model.js:200-234](file://biryanibox-frontend/src/features/chatbots/model.js#L200-L234)

### Integration Points
- The tester is embedded in the chatbots pane and receives the draft flow plus greeting.
- The automation routes and Graph/AI service are part of the broader WhatsApp Automation surface but are not called by the tester itself.
- The README documents the overall module layout and confirms the chat bots section is live.

**Section sources**
- [chatbots-pane.jsx](file://biryanibox-frontend/src/features/chatbots/chatbots-pane.jsx)
- [README.md (WhatsApp Automation):55-74](file://docs/whatsapp-automation/README.md#L55-L74)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)

## Dependency Analysis
The tester depends on the frontend model for matching and on the card preview for rendering. The backend engine is the authoritative implementation; the frontend deliberately mirrors only the matching and rendering decisions relevant to the preview.

```mermaid
graph LR
Chat["BotChat<br/>bot-chat.jsx"] --> Model["model.js"]
Chat --> Preview["card-preview.jsx"]
Model --> Engine["botFlow.js"]
Pane["chatbots-pane.jsx"] --> Chat
Pane --> Routes["whatsappAutomation.js"]
Routes --> Service["whatsappService.js"]
```

**Diagram sources**
- [bot-chat.jsx](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx)
- [model.js](file://biryanibox-frontend/src/features/chatbots/model.js)
- [card-preview.jsx](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx)
- [botFlow.js](file://biryanibox-backend/services/botFlow.js)
- [chatbots-pane.jsx](file://biryanibox-frontend/src/features/chatbots/chatbots-pane.jsx)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)

**Section sources**
- [botFlow.js:1-698](file://biryanibox-backend/services/botFlow.js#L1-L698)
- [model.js:1-283](file://biryanibox-frontend/src/features/chatbots/model.js#L1-L283)
- [bot-chat.jsx:1-266](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx#L1-L266)
- [card-preview.jsx:1-344](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx#L1-L344)
- [chatbots-pane.jsx](file://biryanibox-frontend/src/features/chatbots/chatbots-pane.jsx)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)

## Performance Considerations
- The tester is fully client-side and synchronous for matching; there are no network calls during a test session.
- Trigger matching scans rules in order and stops at the first match, making it O(R) where R is the number of rules.
- Tap routing is O(B) where B is the number of visible buttons on the current card.
- Multi-card runs validate all targets before sending; a single missing target fails fast to avoid partial broadcasts.
- Rendering is bounded by the same limits enforced by the backend (cards, buttons, images, files), keeping previews predictable.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and how to diagnose them in the tester:

- No rule matches and no root card
  - Symptom: A note says nothing is sent.
  - Fix: Add a root card or create a rule whose triggers match the expected words.

- Button tap does nothing
  - Symptom: Tapping a button produces no response.
  - Causes: Blank label, invalid action, or target card missing.
  - Fix: Ensure the button has a non-empty label and a valid action; verify the target card still exists.

- Hand-off appears to stop the bot
  - Symptom: After tapping hand-off, further inputs show a note about the bot being paused.
  - Behavior: This is expected; the tester pauses the bot just like the server does.

- Multi-card run sends fewer cards than expected
  - Symptom: One or more cards are missing.
  - Cause: All-or-nothing validation rejects the run if any target is missing.
  - Fix: Ensure every referenced card exists.

- Preview shows numbered text unexpectedly
  - Symptom: More than ten options appear as numbered text.
  - Cause: Meta’s ladder falls back to numbered text beyond the list threshold.
  - Fix: Reduce options or use lists/bullets appropriately.

**Section sources**
- [bot-chat.jsx:82-143](file://biryanibox-frontend/src/features/chatbots/components/bot-chat.jsx#L82-L143)
- [botFlow.js:275-415](file://biryanibox-backend/services/botFlow.js#L275-L415)
- [card-preview.jsx:135-269](file://biryanibox-frontend/src/features/chatbots/components/card-preview.jsx#L135-L269)

## Conclusion
The interactive bot conversation tester gives owners a reliable, offline way to validate their WhatsApp bot flows. By mirroring the backend’s matching and routing logic, it ensures that what is tested in the dashboard is exactly what customers receive. Use it to confirm greetings, keyword rules, button actions, hand-offs, and fallbacks before saving or sending. When ready to go live, connect the account through the WhatsApp Automation module and verify that inbound messages reach the Inbox and receive the intended automated replies.

[No sources needed since this section summarizes without analyzing specific files]