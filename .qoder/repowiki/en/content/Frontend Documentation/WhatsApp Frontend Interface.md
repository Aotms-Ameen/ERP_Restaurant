# WhatsApp Frontend Interface

<cite>
**Referenced Files in This Document**
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [WhatsAppAutomation.jsx](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx)
- [panes-inbox.jsx](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx)
- [panes-engagement.jsx](file://biryanibox-frontend/src/components/whatsapp/panes-engagement.jsx)
- [ui.jsx](file://biryanibox-frontend/src/components/whatsapp/ui.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [package.json](file://biryanibox-frontend/package.json)
- [README.md](file://biryanibox-frontend/README.md)
</cite>

## Update Summary
**Changes Made**
- Enhanced WhatsApp Channel Pane with secure Meta App Secret input using password masking with reveal toggle
- Added 'App Secret configured' badge display in connection section
- Integrated configuration status in overview checklist for Meta App Secret setup
- Implemented server-side validation for Meta App ID (6-32 digits) and App Secret (32 hexadecimal characters)
- Added has_app_secret boolean flags and app_secret_configured status indicators in API responses
- Updated troubleshooting guide with new security features and validation requirements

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
This document explains the WhatsApp frontend interface embedded inside the restaurant ERP frontend. It covers how the automation module is mounted, how its sub-screens are organized, and how data flows between React components and the backend API. The goal is to make the system understandable for both developers and non-technical readers who need to operate or extend the WhatsApp automation features.

The WhatsApp Automation module provides:
- Connection management for a Meta Cloud API number
- Inbox for conversations with customers
- Templates, campaigns, and chat bots for outbound messaging
- AI assistant configuration and testing
- Analytics for inbound and outbound traffic
- Team permissions scoped to the WhatsApp module
- Business profile editing that can be pushed to Meta when connected
- Secure Meta App Secret management with encrypted storage and signature verification

## Project Structure
The WhatsApp interface lives under `biryanibox-frontend/src/components/whatsapp`. The entry point for the whole application is `main.jsx`, which mounts providers and the router defined in `App.jsx`. The automation module is not a top-level route; it is a dashboard tab rendered by the parent dashboard screen. Deep links use query parameters such as `?tab=automation&sub=inbox`.

```mermaid
graph TB
Main["main.jsx<br/>Provider bootstrap"] --> App["App.jsx<br/>Router and routes"]
App --> Dashboard["Dashboard (parent)<br/>renders automation tab"]
Dashboard --> WA["WhatsAppAutomation.jsx<br/>Module shell"]
WA --> Nav["Sub-navigation chips"]
WA --> Overview["OverviewPane"]
WA --> Inbox["InboxPane"]
WA --> Engagement["Templates / Campaigns / Chat Bots"]
WA --> Assistant["AssistantPane"]
WA --> Analytics["AnalyticsPane"]
WA --> Profile["ProfilePane"]
WA --> Team["TeamPane"]
WA --> Channel["WhatsAppPane"]
```

**Diagram sources**
- [main.jsx:1-26](file://biryanibox-frontend/src/main.jsx#L1-L26)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [WhatsAppAutomation.jsx:1-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L705)

**Section sources**
- [main.jsx:1-26](file://biryanibox-frontend/src/main.jsx#L1-L26)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [WhatsAppAutomation.jsx:1-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L705)

## Core Components
The WhatsApp Automation module is composed of one shell component and several panes. Each pane owns its own data loading, user actions, and error presentation through shared UI primitives.

Key responsibilities:
- Shell: manages sub-tab state, loads overview context, and renders the selected pane.
- Inbox: lists conversations, opens threads, sends replies, marks unread, and integrates with the AI assistant suggestion flow.
- Engagement: manages templates, campaigns, and chat bots.
- Assistant: configures auto-reply behavior, tone, greeting, and knowledge base; includes a test prompt.
- Analytics: shows message counts, delivery status, campaign totals, and bot usage.
- Team: invites staff, assigns WhatsApp roles, and updates or removes members.
- Profile: edits business display name, website, about text, address, and hours.
- Channel: stores credentials, copies webhook URL, verifies with Meta, disconnects, and manages secure Meta App Secret with password masking.

Shared utilities provide consistent loading, action banners, status badges, time formatting, and phone formatting.

**Section sources**
- [WhatsAppAutomation.jsx:1-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L705)
- [panes-inbox.jsx:1-585](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L1-L585)
- [panes-engagement.jsx:1-515](file://biryanibox-frontend/src/components/whatsapp/panes-engagement.jsx#L1-L515)
- [ui.jsx:1-217](file://biryanibox-frontend/src/components/whatsapp/ui.jsx#L1-L217)

## Architecture Overview
The frontend follows a simple React pattern:
- Providers wrap the app once at bootstrap.
- Router defines public and protected routes.
- The dashboard hosts the WhatsApp Automation module as a tab.
- The module shell coordinates sub-tabs and loads shared context.
- Panes call the API layer and render results using shared UI components.

```mermaid
sequenceDiagram
participant User as "User"
participant WA as "WhatsAppAutomation.jsx"
participant API as "whatsappAutomationAPI"
participant Backend as "Backend API"
User->>WA : Open automation tab
WA->>API : Load overview + templates
API->>Backend : GET overview, GET templates
Backend-->>API : JSON payload with webhook_url, app_secret_configured
API-->>WA : Data ready with server webhook URL and config status
WA->>WA : Render selected sub-pane with configured webhook URL
User->>WA : Click WhatsApp Channel
WA->>WA : Use server-provided webhookUrl or fallback to env
User->>WA : Enter Meta App Secret with password masking
WA->>API : Save credentials with encrypted app secret
API->>Backend : PUT account with validation
Backend-->>API : Success with has_app_secret flag
API-->>WA : Update UI with 'App Secret configured' badge
```

**Diagram sources**
- [WhatsAppAutomation.jsx:519-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L519-L705)
- [panes-inbox.jsx:57-269](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L57-L269)

## Detailed Component Analysis

### Module Shell: WhatsAppAutomation
The shell component:
- Maintains the active sub-tab and syncs with the parent dashboard's URL.
- Loads overview and template lists once for the whole module.
- Renders the correct pane based on the current sub-tab.
- Provides navigation chips with an unread badge on the Inbox chip.

Important behaviors:
- Sub-tab selection falls back to Overview if an invalid value is passed.
- Context reload is exposed to child panes so they can refresh after mutations.
- Error and loading states are shown before any pane renders.

```mermaid
flowchart TD
Start(["Mount WhatsAppAutomation"]) --> LoadContext["Load overview + templates"]
LoadContext --> Ready{"Data loaded?"}
Ready --> |No| ShowLoading["Show skeleton"]
Ready --> |Yes| SelectSub["Resolve sub-tab from URL or default"]
SelectSub --> SwitchPane{"Which sub-tab?"}
SwitchPane --> |inbox| InboxPane["Render InboxPane"]
SwitchPane --> |campaigns| CampaignsPane["Render CampaignsPane"]
SwitchPane --> |templates| TemplatesPane["Render TemplatesPane"]
SwitchPane --> |chatbots| ChatBotsPane["Render ChatBotsPane"]
SwitchPane --> |assistant| AssistantPane["Render AssistantPane"]
SwitchPane --> |analytics| AnalyticsPane["Render AnalyticsPane"]
SwitchPane --> |whatsapp| WhatsAppPane["Render WhatsAppPane with webhookUrl"]
SwitchPane --> |team| TeamPane["Render TeamPane"]
SwitchPane --> |profile| ProfilePane["Render ProfilePane"]
SwitchPane --> |other| OverviewPane["Render OverviewPane"]
```

**Diagram sources**
- [WhatsAppAutomation.jsx:519-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L519-L705)

**Section sources**
- [WhatsAppAutomation.jsx:1-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L705)

### Inbox Pane
The Inbox pane supports:
- Filtering by open or closed conversations
- Opening a thread and marking it read
- Sending manual replies
- Suggesting replies via the AI assistant
- Updating conversation status

It uses a two-column layout on desktop and collapses to a single column on mobile. Failed deliveries are shown inline on each bubble.

```mermaid
sequenceDiagram
participant User as "Agent"
participant Inbox as "InboxPane"
participant API as "whatsappAutomationAPI"
participant Backend as "Backend API"
User->>Inbox : Filter by open
Inbox->>API : List conversations(filter=open)
API->>Backend : GET inbox
Backend-->>API : Conversations
API-->>Inbox : Rows
User->>Inbox : Open thread
Inbox->>API : Get conversation(id)
API->>Backend : GET conversation
Backend-->>API : Thread + messages
API-->>Inbox : Thread
User->>Inbox : Send reply
Inbox->>API : Reply(conversationId, body)
API->>Backend : POST reply
Backend-->>API : Result
API-->>Inbox : Update UI and flash
```

**Diagram sources**
- [panes-inbox.jsx:57-269](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L57-L269)

**Section sources**
- [panes-inbox.jsx:1-585](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L1-L585)

### Engagement Panes: Templates, Campaigns, Chat Bots
These panes share a common pattern:
- A list view with inline editor panels
- Validation before saving
- Create, update, delete operations
- Status badges and helpful hints

Templates:
- Support categories, language, placeholders, variables, and approval status.
- Validate presence of name and body.
- Count placeholders and suggest variable names.

Campaigns:
- Attach approved templates or draft templates.
- Target audience by tag.
- Schedule optional send time.
- Confirm before sending and report partial failures.

Chat Bots:
- Keyword, any-message, or new-contact triggers.
- Toggle enablement without deleting rules.
- Track hit counts per bot.

```mermaid
flowchart TD
TStart(["Open Templates"]) --> LoadT["Load templates"]
LoadT --> Draft{"Draft open?"}
Draft --> |No| ListT["Show table"]
Draft --> |Yes| EditT["Inline form"]
EditT --> SaveT{"Name + Body present?"}
SaveT --> |No| WarnT["Show validation warning"]
SaveT --> |Yes| APIT["Create or Update template"]
APIT --> ReloadT["Reload list"]
ListT --> ActionT{"Edit / Delete"}
ActionT --> EditT
ActionT --> RemoveT["Delete template"]
```

**Diagram sources**
- [panes-engagement.jsx:1-515](file://biryanibox-frontend/src/components/whatsapp/panes-engagement.jsx#L1-L515)

**Section sources**
- [panes-engagement.jsx:1-515](file://biryanibox-frontend/src/components/whatsapp/panes-engagement.jsx#L1-L515)

### Assistant Pane
The Assistant pane lets operators:
- Enable or disable automatic replies
- Configure auto-reply behavior for keyword bots
- Restrict replies to business hours
- Choose tone, greeting, and knowledge base
- Test the assistant with a sample question

If no model key is configured on the server, the assistant answers only from the provided facts.

**Section sources**
- [panes-inbox.jsx:271-426](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L271-L426)

### Analytics Pane
The Analytics pane displays:
- Totals for received, sent, delivered percentage, open chats, unread, and contacts
- Daily series for inbound and outbound messages
- Outbound delivery status breakdown
- Campaign totals and top bots

Users can switch between 7, 30, and 90-day windows and refresh the data.

**Section sources**
- [panes-inbox.jsx:428-585](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L428-L585)

### Team Pane
The Team pane manages WhatsApp-specific permissions:
- Invite existing staff members
- Assign Admin, Agent, or Viewer roles
- Change role or remove a member
- Display ERP role alongside WhatsApp role

These labels affect only the WhatsApp module and do not change ERP access.

**Section sources**
- [WhatsAppAutomation.jsx:404-521](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L404-L521)

### Business Profile Pane
The Profile pane edits:
- Display name
- Website
- About text
- Address
- Opening hours

Saving updates local storage and optionally pushes changes to Meta when the number is connected.

**Section sources**
- [WhatsAppAutomation.jsx:523-591](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L523-L591)

### WhatsApp Channel Pane
The Channel pane handles connection setup with enhanced security features:
- Store business name, phone number ID, WABA ID, access token, verify token, and Meta App Secret
- Copy the webhook callback URL
- Verify credentials with Meta
- Disconnect the account
- Show verification date and quality rating when available
- **Updated** Provide secure Meta App Secret input with password masking and reveal toggle
- **Updated** Display 'App Secret configured' badge when secret is stored
- **Updated** Include configuration status in overview checklist

**Enhanced Security Features:**
The channel pane now includes a `SecretInput` component that provides password-style masking for sensitive values like the Meta App Secret. Users can toggle visibility using eye icons while ensuring the secret is never stored in localStorage, URLs, or response payloads. The component maintains the value only in React state until it's saved to the server.

```mermaid
flowchart TD
A["WhatsAppPane receives account + webhookUrl prop"] --> B{"Server webhookUrl provided?"}
B --> |Yes| C["Use server webhookUrl directly"]
B --> |No| D["Construct from VITE_API_URL + '/whatsapp-automation/webhook'"]
C --> E["Display URL in UI"]
D --> E
E --> F["User copies URL for Meta setup"]
F --> G["User enters Meta App Secret with password masking"]
G --> H["SecretInput component with reveal toggle"]
H --> I["Save credentials with encrypted app secret"]
I --> J["Update UI with 'App Secret configured' badge"]
```

**Diagram sources**
- [WhatsAppAutomation.jsx:184-189](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L184-L189)
- [WhatsAppAutomation.jsx:227-402](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L227-L402)

**Section sources**
- [WhatsAppAutomation.jsx:184-402](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L184-L402)

### Webhook URL Resolution Logic
The webhook URL resolution follows a strict priority order to ensure consistency between Meta's configuration and the UI display:

1. **Server-provided URL**: If the backend returns a `webhook_url` field in the overview response, this takes precedence
2. **Environment fallback**: If no server URL is provided, construct from `VITE_API_URL` environment variable plus `/whatsapp-automation/webhook` path
3. **Default fallback**: If neither is available, use `http://localhost:5000/api` as the base

This approach solves the common deployment issue where build-time environment variables might differ from runtime values, ensuring Meta always receives the correct public URL.

**Section sources**
- [WhatsAppAutomation.jsx:184-189](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L184-L189)
- [whatsappAutomation.js:65-68](file://biryanibox-backend/routes/whatsappAutomation.js#L65-L68)

### Shared UI Primitives
The shared UI file provides:
- Pane header wrapper
- KPI tiles
- Field wrappers with help text
- Input, select, and textarea class constants
- Toggle buttons
- Status badges mapped to semantic tones
- Empty and Loading skeletons
- Flash banners for success and failure
- useLoader hook for declarative data fetching
- useAction hook for mutating calls with busy state and feedback
- Time formatting helpers
- Phone formatting helper

These primitives keep every pane visually consistent with the rest of the ERP.

**Section sources**
- [ui.jsx:1-217](file://biryanibox-frontend/src/components/whatsapp/ui.jsx#L1-L217)

## Dependency Analysis
The frontend depends on:
- React and React DOM for rendering
- React Router for navigation
- Framer Motion for animations where used
- Lucide React for icons
- QR code generation for table QR functionality
- Tailwind CSS and PostCSS for styling
- Vite for development and build tooling

At runtime, the WhatsApp module depends on the API layer exported by the services module. All panes call `whatsappAutomationAPI` methods rather than making fetch calls directly.

```mermaid
graph LR
MainJSX["main.jsx"] --> AppJSX["App.jsx"]
AppJSX --> WA["WhatsAppAutomation.jsx"]
WA --> Inbox["panes-inbox.jsx"]
WA --> Engagement["panes-engagement.jsx"]
WA --> UI["ui.jsx"]
WA --> API["services/api.js"]
API --> Backend["Backend API"]
Backend --> WebhookURL["webhook_url in overview response"]
Backend --> ConfigStatus["app_secret_configured status"]
```

**Diagram sources**
- [main.jsx:1-26](file://biryanibox-frontend/src/main.jsx#L1-L26)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [WhatsAppAutomation.jsx:1-705](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L705)

**Section sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)

## Performance Considerations
- Lazy loading of heavy dashboard screens reduces initial bundle size for customer-facing pages.
- The automation module loads overview and templates once and shares them across panes.
- useLoader avoids flashing skeletons during silent reloads after mutations.
- useAction centralizes busy state and banner feedback, reducing redundant UI logic.
- Inline styles and Tailwind classes avoid large custom CSS bundles.
- Mobile-first responsive layouts prevent unnecessary reflows on small screens.
- Server-provided webhook URLs eliminate the need for client-side URL construction calculations.
- Password masking for sensitive inputs prevents accidental exposure of secrets in browser memory.

## Troubleshooting Guide
Common issues and resolutions:
- Webhook not receiving messages:
  - Ensure the callback URL is saved in Meta's app dashboard and subscribed to the messages field.
  - Use HTTPS; localhost only works through a tunnel.
  - Verify the token by pressing "Verify with Meta."
  - Check that the server-provided webhook URL matches your deployment's public domain.
- Replies saved but not delivered:
  - Check whether the number is connected.
  - Inspect the failed reason shown in the conversation bubble or campaign result.
- Assistant returns knowledge-only answers:
  - No model key is set on the server; add OPENAI_API_KEY or OPENROUTER_API_KEY to the backend environment.
- Template submission rejected:
  - Review category, language, and placeholder count.
  - Set status to pending for Meta review.
- Campaign partially failed:
  - Read the delivered and failed counts.
  - Investigate recipient validity and template approval status.
- Webhook URL mismatch between Meta and UI:
  - The server now provides the authoritative webhook URL in the overview response.
  - If URLs still don't match, check the WHATSAPP_WEBHOOK_PUBLIC_URL environment variable on the server.
  - The UI will automatically use the server-provided URL when available.
- **New** Meta App Secret validation errors:
  - Ensure the Meta App ID contains only numeric digits and is between 6-32 characters long.
  - Verify the App Secret contains exactly 32 hexadecimal characters (0-9, a-f).
  - If you receive encryption key errors, ensure WHATSAPP_ENCRYPTION_KEY is properly configured on the server.
- **New** App Secret not working:
  - Check if the 'App Secret configured' badge appears in the connection section.
  - Verify that the webhook endpoint is receiving signatures correctly.
  - Look for console warnings about missing or invalid app secrets.
  - Re-save the app secret if the encryption key was rotated.

**Section sources**
- [WhatsAppAutomation.jsx:184-402](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L184-L402)
- [panes-inbox.jsx:21-55](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L21-L55)
- [panes-engagement.jsx:40-68](file://biryanibox-frontend/src/components/whatsapp/panes-engagement.jsx#L40-L68)
- [panes-inbox.jsx:271-426](file://biryanibox-frontend/src/components/whatsapp/panes-inbox.jsx#L271-L426)
- [whatsappAutomation.js:65-68](file://biryanibox-backend/routes/whatsappAutomation.js#L65-L68)
- [whatsappAutomation.js:438-487](file://biryanibox-backend/routes/whatsappAutomation.js#L438-L487)

## Conclusion
The WhatsApp frontend interface is a focused, modular dashboard tab that integrates cleanly with the restaurant ERP. It separates concerns into clear panes, uses shared UI primitives for consistency, and communicates with the backend through a single API surface. Operators can connect a number, manage conversations, automate replies, run campaigns, and measure performance—all within a familiar glass-themed interface.

The recent enhancements significantly improve security and usability:
- **Secure Meta App Secret Management**: The password masking with reveal toggle ensures sensitive credentials are never accidentally exposed while maintaining ease of use during configuration.
- **Enhanced Configuration Status**: The 'App Secret configured' badge and overview checklist integration provide clear visual feedback about setup progress.
- **Robust Validation**: Server-side validation for Meta App ID (6-32 digits) and App Secret (32 hexadecimal characters) prevents configuration errors before they reach Meta's systems.
- **Improved API Responses**: The addition of `has_app_secret` boolean flags and `app_secret_configured` status indicators enables better UI state management and user guidance.

These improvements ensure that Meta's configuration and the UI display remain synchronized, eliminating deployment-related URL mismatches while providing a more reliable and secure webhook setup experience with proper credential handling and validation.