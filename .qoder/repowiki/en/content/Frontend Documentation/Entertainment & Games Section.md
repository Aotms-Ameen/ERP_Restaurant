# Entertainment & Games Section

<cite>
**Referenced Files in This Document**
- [Games.jsx](file://biryanibox-frontend/src/pages/Games.jsx)
- [OrderCountdown.jsx](file://biryanibox-frontend/src/components/OrderCountdown.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [Navbar.jsx](file://biryanibox-frontend/src/components/Navbar.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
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
The Entertainment & Games section provides a lightweight, device-local gaming experience for customers while they wait for their orders. It includes three mini-games: Tic-Tac-Toe, Memory Match, and a Biryani Quiz. The page also shows a live order strip that tracks an active order’s progress without interfering with gameplay or the kitchen workflow. Scores are stored locally on the device and do not touch any backend service.

## Project Structure
The entertainment feature lives entirely in the frontend application. The routing is registered under /games and linked from the main navigation. A shared countdown component visualizes order timing alongside gameplay.

```mermaid
graph TB
subgraph "Frontend"
App["App.jsx<br/>Routes"]
Navbar["Navbar.jsx<br/>Navigation"]
GamesPage["Games.jsx<br/>Games Page"]
Countdown["OrderCountdown.jsx<br/>Order Timer"]
API["api.js<br/>ordersAPI.track()"]
end
Navbar --> App
App --> GamesPage
GamesPage --> Countdown
GamesPage --> API
```

**Diagram sources**
- [App.jsx:40-56](file://biryanibox-frontend/src/App.jsx#L40-L56)
- [Navbar.jsx:63-70](file://biryanibox-frontend/src/components/Navbar.jsx#L63-L70)
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)
- [api.js:121-142](file://biryanibox-frontend/src/services/api.js#L121-L142)

**Section sources**
- [App.jsx:40-56](file://biryanibox-frontend/src/App.jsx#L40-L56)
- [Navbar.jsx:63-70](file://biryanibox-frontend/src/components/Navbar.jsx#L63-L70)

## Core Components
- Games page: hosts three games, manages local scores, and optionally displays an active order strip.
- Active Order Strip: polls order status via the API and renders the countdown when an order is active.
- Tic-Tac-Toe: player vs house with minimax AI and occasional randomness to keep rounds fun.
- Memory Match: flip-to-match pairs with move counter, elapsed time, and personal best tracking.
- Biryani Quiz: five questions with immediate feedback and final score summary.
- OrderCountdown: live MM:SS timer with ETA, completion celebration, and accessibility considerations.

Key behaviors:
- All game scores persist in localStorage only; no account linkage.
- The active order strip uses a polling interval and stops when the order reaches a terminal state.
- The countdown integrates delivery distance into ETA for delivery orders.

**Section sources**
- [Games.jsx:13-43](file://biryanibox-frontend/src/pages/Games.jsx#L13-L43)
- [Games.jsx:111-265](file://biryanibox-frontend/src/pages/Games.jsx#L111-L265)
- [Games.jsx:267-403](file://biryanibox-frontend/src/pages/Games.jsx#L267-L403)
- [Games.jsx:405-552](file://biryanibox-frontend/src/pages/Games.jsx#L405-L552)
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)
- [api.js:121-142](file://biryanibox-frontend/src/services/api.js#L121-L142)

## Architecture Overview
The Games page composes UI components and orchestrates local state. When an active order exists, it polls the backend for updates and renders the countdown. Game logic is self-contained within each game component and communicates results back to the parent for score persistence.

```mermaid
sequenceDiagram
participant User as "User"
participant Nav as "Navbar"
participant Router as "App Routes"
participant Games as "Games Page"
participant Strip as "ActiveOrderStrip"
participant API as "ordersAPI.track()"
participant Timer as "OrderCountdown"
User->>Nav : Click "Games"
Nav->>Router : Navigate to "/games"
Router-->>Games : Render Games Page
Games->>Games : Load local scores (localStorage)
Games->>Strip : Pass active order metadata
Strip->>API : Poll track(orderId) every 12s
API-->>Strip : Order data or error
Strip->>Timer : Render countdown if order present
Note over Strip,Timer : Stops polling when order becomes terminal
```

**Diagram sources**
- [Navbar.jsx:63-70](file://biryanibox-frontend/src/components/Navbar.jsx#L63-L70)
- [App.jsx:40-56](file://biryanibox-frontend/src/App.jsx#L40-L56)
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)
- [api.js:121-142](file://biryanibox-frontend/src/services/api.js#L121-L142)
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)

## Detailed Component Analysis

### Games Page
Responsibilities:
- Route registration and navigation entry point.
- Tabbed interface for switching between games.
- Local score management across games.
- Optional active order strip integration.

Data flow:
- On mount, load persisted scores from localStorage.
- Each game reports outcomes via callbacks; the page updates the corresponding score segment.
- If an active order exists, render the order strip which polls the API and shows the countdown.

```mermaid
flowchart TD
Start(["Mount Games Page"]) --> LoadScores["Load scores from localStorage"]
LoadScores --> CheckActive{"Active order?"}
CheckActive --> |Yes| ShowStrip["Render ActiveOrderStrip"]
CheckActive --> |No| ShowTabs["Show game tabs"]
ShowStrip --> ShowTabs
ShowTabs --> SelectGame{"Select game"}
SelectGame --> |TicTacToe| PlayTTT["Play Tic-Tac-Toe"]
SelectGame --> |Memory| PlayMem["Play Memory Match"]
SelectGame --> |Quiz| PlayQuiz["Play Biryani Quiz"]
PlayTTT --> RecordTTT["Record outcome -> update scores"]
PlayMem --> RecordMem["Record moves/time -> update scores"]
PlayQuiz --> RecordQuiz["Record score -> update scores"]
RecordTTT --> Persist["Persist scores to localStorage"]
RecordMem --> Persist
RecordQuiz --> Persist
Persist --> End(["Idle until next interaction"])
```

**Diagram sources**
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)

**Section sources**
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)

### Active Order Strip
Responsibilities:
- Polls order status using ordersAPI.track at a fixed interval.
- Clears local active order reference when the order reaches a terminal state.
- Renders the countdown component when order data is available.

Behavior highlights:
- Uses a 12-second polling interval.
- Handles network errors gracefully by showing a fallback message.
- Removes the active order from localStorage once terminal.

```mermaid
flowchart TD
Init(["Init ActiveOrderStrip"]) --> HasID{"Has orderId?"}
HasID --> |No| Hide["Hide strip"]
HasID --> |Yes| Poll["Poll ordersAPI.track()"]
Poll --> Success{"Response OK?"}
Success --> |Yes| Update["Set order state"]
Update --> Terminal{"Terminal status?"}
Terminal --> |Yes| Cleanup["Remove active order from localStorage"]
Terminal --> |No| Continue["Continue polling"]
Success --> |No| Error["Set failed flag"]
Error --> Continue
Continue --> Poll
Cleanup --> Hide
```

**Diagram sources**
- [Games.jsx:47-109](file://biryanibox-frontend/src/pages/Games.jsx#L47-L109)
- [api.js:121-142](file://biryanibox-frontend/src/services/api.js#L121-L142)

**Section sources**
- [Games.jsx:47-109](file://biryanibox-frontend/src/pages/Games.jsx#L47-L109)

### Tic-Tac-Toe
Responsibilities:
- Player vs House gameplay with minimax-based AI.
- Occasional random moves to keep gameplay engaging.
- Tracks wins, losses, draws per session and persists them.

Algorithm overview:
- winnerOf checks all winning lines.
- minimax evaluates board states recursively.
- houseMove chooses optimal moves but occasionally picks randomly.

```mermaid
flowchart TD
Start(["Start Round"]) --> Board["Initialize 3x3 board"]
Board --> TurnX{"Player turn?"}
TurnX --> |Yes| PlaceX["Place X"]
PlaceX --> CheckWin{"Winner or Draw?"}
CheckWin --> |Yes| Outcome["Set outcome"]
CheckWin --> |No| TurnO{"House turn?"}
TurnO --> |Yes| HouseMove["Compute move (minimax + random)"]
HouseMove --> PlaceO["Place O"]
PlaceO --> CheckWin
TurnO --> |No| Wait["Wait for user input"]
Wait --> TurnX
Outcome --> Record["Record result -> update scores"]
Record --> Reset["Reset round"]
Reset --> Board
```

**Diagram sources**
- [Games.jsx:111-265](file://biryanibox-frontend/src/pages/Games.jsx#L111-L265)

**Section sources**
- [Games.jsx:111-265](file://biryanibox-frontend/src/pages/Games.jsx#L111-L265)

### Memory Match
Responsibilities:
- Flip cards to find matching pairs.
- Track moves, elapsed time, and personal bests.
- Shuffle deck on reset.

Flow:
- Build shuffled deck with food-themed emojis.
- Open two cards; if match, mark matched; else close after delay.
- On completion, record moves and seconds.

```mermaid
flowchart TD
Start(["Start Memory Match"]) --> Deck["Build shuffled deck"]
Deck --> FlipA["Flip card A"]
FlipA --> FlipB["Flip card B"]
FlipB --> Compare{"Same emoji?"}
Compare --> |Yes| MarkMatch["Mark both matched"]
Compare --> |No| CloseCards["Close cards after delay"]
MarkMatch --> Pairs{"All pairs matched?"}
CloseCards --> FlipA
Pairs --> |Yes| Complete["Complete -> record moves/time"]
Pairs --> |No| FlipA
Complete --> Reset["Shuffle and reset"]
Reset --> Deck
```

**Diagram sources**
- [Games.jsx:267-403](file://biryanibox-frontend/src/pages/Games.jsx#L267-L403)

**Section sources**
- [Games.jsx:267-403](file://biryanibox-frontend/src/pages/Games.jsx#L267-L403)

### Biryani Quiz
Responsibilities:
- Present five questions about biryani culture and cooking.
- Provide immediate feedback and advance to next question.
- Summarize final score and personal best.

Flow:
- Track current question index, selected option, and score.
- On selection, show correct/wrong feedback.
- Advance through questions; on last, show final score.

```mermaid
flowchart TD
Start(["Start Quiz"]) --> Q1["Question 1"]
Q1 --> Choose{"Pick answer"}
Choose --> Feedback["Show correct/wrong"]
Feedback --> Next{"More questions?"}
Next --> |Yes| Q2["Next Question"]
Next --> |No| Score["Show final score"]
Score --> Best["Update personal best"]
Best --> Restart["Restart quiz"]
Restart --> Q1
```

**Diagram sources**
- [Games.jsx:405-552](file://biryanibox-frontend/src/pages/Games.jsx#L405-L552)

**Section sources**
- [Games.jsx:405-552](file://biryanibox-frontend/src/pages/Games.jsx#L405-L552)

### OrderCountdown
Responsibilities:
- Display live MM:SS countdown to ETA.
- Switch to total elapsed time upon completion.
- Trigger one-shot confetti celebration when order completes.

Key logic:
- ETA combines cooking minutes and travel minutes for delivery orders.
- Uses updated timestamps to compute finish time.
- Respects reduced motion preferences.

```mermaid
flowchart TD
Start(["Render OrderCountdown"]) --> ComputeETA["Compute ETA (cooking + travel)"]
ComputeETA --> Tick["Tick every second"]
Tick --> Done{"Order terminal?"}
Done --> |No| ShowRemaining["Show remaining seconds"]
Done --> |Yes| ShowElapsed["Show elapsed time"]
ShowElapsed --> Celebrate["One-shot party blast"]
Celebrate --> End(["Done"])
ShowRemaining --> Tick
```

**Diagram sources**
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)

**Section sources**
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)

## Dependency Analysis
- Routing: App.jsx registers /games route.
- Navigation: Navbar.jsx includes a link to /games.
- API usage: Games.jsx uses ordersAPI.track for live order updates.
- Shared UI: OrderCountdown is used by the active order strip.

```mermaid
graph LR
App["App.jsx"] --> GamesRoute["/games route"]
Navbar["Navbar.jsx"] --> GamesRoute
Games["Games.jsx"] --> OrdersAPI["ordersAPI.track()"]
Games --> Countdown["OrderCountdown.jsx"]
```

**Diagram sources**
- [App.jsx:40-56](file://biryanibox-frontend/src/App.jsx#L40-L56)
- [Navbar.jsx:63-70](file://biryanibox-frontend/src/components/Navbar.jsx#L63-L70)
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)
- [api.js:121-142](file://biryanibox-frontend/src/services/api.js#L121-L142)
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)

**Section sources**
- [App.jsx:40-56](file://biryanibox-frontend/src/App.jsx#L40-L56)
- [Navbar.jsx:63-70](file://biryanibox-frontend/src/components/Navbar.jsx#L63-L70)
- [Games.jsx:555-684](file://biryanibox-frontend/src/pages/Games.jsx#L555-L684)
- [api.js:121-142](file://biryanibox-frontend/src/services/api.js#L121-L142)
- [OrderCountdown.jsx:81-205](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L81-L205)

## Performance Considerations
- Local storage operations are wrapped in try/catch to handle private mode and storage restrictions.
- Polling interval for order tracking is set to 12 seconds to balance freshness and network overhead.
- Minimax AI is efficient for a 3x3 board; occasional random moves reduce computational variance and improve playability.
- Countdown updates use a single interval and avoid unnecessary re-renders by computing derived values.
- Reduced motion preference is respected in animations to improve accessibility and performance on low-end devices.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Scores not persisting: Ensure localStorage is available; the code handles private mode by catching exceptions.
- Order strip not updating: Verify ordersAPI.track responds correctly; check network connectivity and server availability.
- Countdown stuck: Confirm order status transitions to terminal states; ensure updated_at or event timestamps are present.
- Confetti not appearing: Reduced motion settings may disable animations; verify browser accessibility preferences.

**Section sources**
- [Games.jsx:25-43](file://biryanibox-frontend/src/pages/Games.jsx#L25-L43)
- [Games.jsx:47-109](file://biryanibox-frontend/src/pages/Games.jsx#L47-L109)
- [OrderCountdown.jsx:93-110](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L93-L110)

## Conclusion
The Entertainment & Games section delivers a focused, device-local gaming experience that complements the ordering workflow. It integrates seamlessly with navigation and order tracking while keeping gameplay isolated from backend systems. The design prioritizes simplicity, accessibility, and performance, ensuring customers stay engaged while waiting for their meals.

[No sources needed since this section summarizes without analyzing specific files]