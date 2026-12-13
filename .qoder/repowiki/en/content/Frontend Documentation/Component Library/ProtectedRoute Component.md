# ProtectedRoute Component

<cite>
**Referenced Files in This Document**
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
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
This document explains the ProtectedRoute component, which enforces authentication and role-based access control (RBAC) on protected routes. It covers how the component integrates with the authentication context, verifies sessions, handles different user roles (customer, waiter, chef, manager, owner, delivery/rider), and manages redirect logic for unauthorized access. It also provides guidance on protecting routes by role, creating custom authorization rules, handling loading states during authentication checks, and extending the component for advanced permission scenarios.

## Project Structure
The ProtectedRoute component lives under the frontend’s components directory and is used within the application’s route configuration to guard staff-only and rider-only pages. The authentication state and lifecycle are provided by an AuthProvider that initializes the session from a token and exposes user data and flags through a React context.

```mermaid
graph TB
subgraph "Frontend"
A["App.jsx<br/>Routes"] --> B["ProtectedRoute.jsx<br/>Guard"]
B --> C["AuthContext.jsx<br/>AuthProvider"]
C --> D["useContextHooks.js<br/>useAuth()"]
end
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Core Components
- ProtectedRoute: A route guard that renders children only when the current user is authenticated and authorized by role. It shows a loading indicator while the initial session verification completes, redirects unauthenticated users to the auth page, and redirects riders away from staff routes.
- AuthContext: Provides user state, loading/error flags, and authReady status. It validates the session on mount using a /me endpoint and clears state on 401 events.
- useContextHooks: Exposes useAuth hook to consume the AuthContext.
- App.jsx: Demonstrates usage of ProtectedRoute to protect the rider portal and staff dashboard routes.

Key responsibilities:
- Authentication verification: Wait for authReady before making routing decisions.
- Role-based access control: Allow or deny access based on allowedRoles prop.
- Redirect logic: Route unauthenticated users to /auth; route riders to /rider; route unauthorized users to home or /auth depending on role.
- Loading UX: Show a spinner while verifying the session.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Architecture Overview
The following diagram illustrates how ProtectedRoute interacts with the authentication context and router to enforce access control.

```mermaid
sequenceDiagram
participant Router as "React Router"
participant Guard as "ProtectedRoute"
participant Auth as "AuthContext"
participant API as "Backend /me"
participant Target as "Target Page"
Router->>Guard : Render route element
Guard->>Auth : Read { user, authReady }
alt authReady is false
Guard-->>Router : Show loading UI
else authReady is true
alt user is null
Guard-->>Router : Navigate to /auth
else user exists
alt user.role is delivery/rider and not allowed
Guard-->>Router : Navigate to /rider
else user.role not in allowedRoles
Guard-->>Router : Navigate to "/" or "/auth"
else allowed
Guard-->>Target : Render children
end
end
end
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Detailed Component Analysis

### ProtectedRoute
ProtectedRoute is a small but critical component that gates access to routes based on authentication and role. It reads user and authReady from the authentication context and applies the following logic:
- While authReady is false, it renders a loading indicator to avoid flash redirects.
- If no user is present, it navigates to the authentication page.
- If the user has a delivery or rider role and is not explicitly allowed, it navigates to the rider portal.
- If the user’s role is not included in allowedRoles, it navigates to home for customers or to the auth page for other roles.
- Otherwise, it renders the protected children.

```mermaid
flowchart TD
Start(["Render ProtectedRoute"]) --> CheckReady{"authReady?"}
CheckReady --> |No| ShowLoading["Show 'Verifying session…'"]
ShowLoading --> End(["Exit"])
CheckReady --> |Yes| HasUser{"user present?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| IsRider{"role in ['delivery','rider'] and not allowed?"}
IsRider --> |Yes| ToRider["Navigate to /rider"]
IsRider --> |No| Allowed{"allowedRoles includes user.role?"}
Allowed --> |No| DecideDest{"user.role === 'customer'?"}
DecideDest --> |Yes| ToHome["Navigate to /"]
DecideDest --> |No| ToAuth2["Navigate to /auth"]
Allowed --> |Yes| Render["Render children"]
ToAuth --> End
ToRider --> End
ToHome --> End
ToAuth2 --> End
Render --> End
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

Usage examples in App.jsx:
- Rider portal: Protects /rider with allowedRoles including delivery and rider.
- Staff dashboard: Protects /dashboard and nested routes with allowedRoles including owner, manager, waiter, and chef.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [App.jsx:57-84](file://biryanibox-frontend/src/App.jsx#L57-L84)

### AuthContext Integration
The authentication context provides:
- user: normalized user object with fields like id, name, email, role, etc.
- authReady: boolean indicating whether the initial session check (/me) has completed.
- login, register, logout, updateUser: functions to manage authentication state.

On mount, if a token exists, the context calls the backend /me endpoint to validate the session and populate user state. On 401 responses, it clears user state and ensures authReady is set so guards can redirect.

```mermaid
classDiagram
class AuthContext {
+user
+loading
+error
+authReady
+login(emailOrRole, password)
+commitLogin(user, token)
+register(name, email, phone, password)
+logout()
+updateUser(updates)
}
class ProtectedRoute {
+children
+allowedRoles
}
ProtectedRoute --> AuthContext : "reads user, authReady via useAuth()"
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

### Route Protection Examples
Examples of protecting routes by role are defined in App.jsx:
- Rider portal route uses allowedRoles=['delivery', 'rider'].
- Staff dashboard routes use allowedRoles=['owner', 'manager', 'waiter', 'chef'].

These examples demonstrate how to configure ProtectedRoute for different roles and ensure that only authorized users can access specific areas.

**Section sources**
- [App.jsx:57-84](file://biryanibox-frontend/src/App.jsx#L57-L84)

### Custom Authorization Rules
To create custom authorization rules:
- Extend the allowedRoles prop to include additional roles or combinations.
- Add conditional checks inside ProtectedRoute for more complex logic, such as feature flags, account status, or department-based permissions.
- Use the user object fields exposed by AuthContext (e.g., role, is_active) to refine access decisions.

For example, you could add a rule that denies access to inactive accounts or restricts certain features based on loyalty points or order count.

[No sources needed since this section provides general guidance]

### Handling Loading States During Authentication Checks
While authReady is false, ProtectedRoute displays a loading indicator. This prevents a flash redirect to the login screen while the session is being validated. Ensure your app wraps routes with ProtectedRoute to provide consistent UX during authentication checks.

**Section sources**
- [ProtectedRoute.jsx:10-19](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L10-L19)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

### Extending for Advanced Permission Scenarios
To support advanced scenarios:
- Introduce a permissions array on the user object and check against it in ProtectedRoute.
- Implement fine-grained checks for actions (e.g., create, edit, delete) beyond role-based access.
- Combine role checks with business rules (e.g., time-based access, region restrictions).

[No sources needed since this section provides general guidance]

## Dependency Analysis
ProtectedRoute depends on:
- react-router-dom Navigate for programmatic redirection.
- useAuth hook to read user and authReady from AuthContext.
- AuthContext for session validation and state management.

```mermaid
graph LR
PR["ProtectedRoute.jsx"] --> NR["react-router-dom Navigate"]
PR --> UA["useContextHooks.js useAuth()"]
UA --> AC["AuthContext.jsx"]
APP["App.jsx"] --> PR
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Performance Considerations
- Avoid unnecessary re-renders by keeping ProtectedRoute lightweight and relying on context updates.
- Ensure authReady is set promptly after the initial /me call to minimize loading UI duration.
- Prefer minimal redirects to prevent navigation loops; the component avoids bouncing back to the guarded page when unauthorized.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Flash redirect to login: Ensure authReady is checked before rendering children. The component already shows a loading indicator while authReady is false.
- Riders redirected unexpectedly: Confirm allowedRoles includes delivery or rider when guarding rider-specific routes.
- Unauthorized users stuck on blank screen: The component navigates to safe destinations (/ or /auth) instead of re-rendering the guarded route.

If you encounter unexpected behavior:
- Verify that AuthContext sets authReady after the /me call completes.
- Check that 401 events clear user state and set authReady to allow redirects.
- Review allowedRoles configuration in App.jsx for each route.

**Section sources**
- [ProtectedRoute.jsx:10-33](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L10-L33)
- [AuthContext.jsx:18-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L49)
- [App.jsx:57-84](file://biryanibox-frontend/src/App.jsx#L57-L84)

## Conclusion
ProtectedRoute provides a robust foundation for authentication and role-based access control in the application. By integrating with AuthContext, it ensures secure routing, appropriate redirects, and a smooth user experience during session verification. You can extend it to support advanced permission models and fine-grained authorization as your application grows.

[No sources needed since this section summarizes without analyzing specific files]