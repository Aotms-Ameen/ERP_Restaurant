# Contact Page

<cite>
**Referenced Files in This Document**
- [Contact.jsx](file://biryanibox-frontend/src/pages/Contact.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [contact.js](file://biryanibox-backend/routes/contact.js)
- [Footer.jsx](file://biryanibox-frontend/src/components/Footer.jsx)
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
This document explains the Contact page component and its backend integration. It covers the contact form fields, validation behavior, contact information display, social link, submission flow to the backend API, success and error handling, business hours, responsive design, accessibility considerations, and current spam prevention and rate limiting status.

## Project Structure
The Contact page is implemented as a React component that renders:
- A hero section with a call-to-action headline and description.
- A left column showing contact details such as address, phone, email, and opening hours.
- A right column containing the contact form.
- A success state after successful submission.

```mermaid
graph TB
subgraph "Frontend"
C["Contact.jsx"]
S["services/api.js<br/>contactAPI.send()"]
end
subgraph "Backend"
R["routes/contact.js<br/>POST /api/contact"]
DB[("Postgres<br/>contactMessage")]
end
C --> S
S --> R
R --> DB
```

**Diagram sources**
- [Contact.jsx:34-70](file://biryanibox-frontend/src/pages/Contact.jsx#L34-L70)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)

**Section sources**
- [Contact.jsx:1-204](file://biryanibox-frontend/src/pages/Contact.jsx#L1-L204)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:1-96](file://biryanibox-backend/routes/contact.js#L1-L96)

## Core Components
- Contact page component: Renders the page layout, contact cards, and the contact form. It manages local state for the form, submission status, and errors.
- Contact API client: Exposes `contactAPI.send()` which POSTs to `/contact`.
- Backend contact route: Validates required fields, persists the message, and notifies staff via in-app notifications.

Key responsibilities:
- Form input binding and basic validation on submit.
- Displaying contact information including address, phone, email, and business hours.
- Submitting data to the backend and updating UI based on success or error.

**Section sources**
- [Contact.jsx:34-70](file://biryanibox-frontend/src/pages/Contact.jsx#L34-L70)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)

## Architecture Overview
The Contact page follows a simple client-server flow:
- The user fills out the form.
- On submit, the frontend validates required fields and calls `contactAPI.send()`.
- The backend route validates inputs, stores the message, and notifies active owners/managers.
- The frontend updates to a success view or shows an error.

```mermaid
sequenceDiagram
participant U as "User"
participant F as "Contact.jsx"
participant A as "api.js<br/>contactAPI.send()"
participant B as "routes/contact.js"
participant D as "Postgres<br/>contactMessage"
U->>F : Fill form and click Send
F->>F : Validate name/email/message
F->>A : POST /contact {name,email,date_requested,guest_count,message}
A->>B : HTTP request
B->>B : Validate required fields
B->>D : Create contactMessage
D-->>B : Persisted record
B-->>A : 201 {success : true,data,message}
A-->>F : Promise resolves
F->>F : Show success state
```

**Diagram sources**
- [Contact.jsx:48-70](file://biryanibox-frontend/src/pages/Contact.jsx#L48-L70)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)

## Detailed Component Analysis

### Contact Form Fields and Validation
Fields rendered by the component include:
- Name (required)
- Email (required)
- Date requested (optional)
- Number of guests (optional)
- Message (required)

Validation behavior:
- Required checks are performed before sending: name, email, and message must be non-empty after trimming.
- If any required field is missing, an error message is displayed and no network request is made.
- The email type attribute is set to `email`, enabling browser-native email format validation.

Note: There is no explicit regular expression email validation beyond the native `type="email"` behavior.

**Section sources**
- [Contact.jsx:36-46](file://biryanibox-frontend/src/pages/Contact.jsx#L36-L46)
- [Contact.jsx:48-70](file://biryanibox-frontend/src/pages/Contact.jsx#L48-L70)
- [Contact.jsx:157-183](file://biryanibox-frontend/src/pages/Contact.jsx#L157-L183)

### Contact Information Display
The page displays:
- Physical location card with address lines.
- Phone number card with a clickable tel link.
- Email card with a clickable mailto link.
- Opening hours card with weekday and weekend schedules.
- A website link card pointing to the official site.

These cards are defined in a constant array and rendered dynamically.

**Section sources**
- [Contact.jsx:9-32](file://biryanibox-frontend/src/pages/Contact.jsx#L9-L32)
- [Contact.jsx:95-126](file://biryanibox-frontend/src/pages/Contact.jsx#L95-L126)

### Social Media Links Integration
The page includes a website link card. No dedicated social media icons or links are present in this component. Additional social links can be added by extending the contact cards or adding a new section.

**Section sources**
- [Contact.jsx:119-125](file://biryanibox-frontend/src/pages/Contact.jsx#L119-L125)

### Quick Contact Options
Quick actions available:
- Click the phone card to dial the number.
- Click the email card to open the default mail client.
- Use the website card to visit the main site.

**Section sources**
- [Contact.jsx:15-26](file://biryanibox-frontend/src/pages/Contact.jsx#L15-L26)
- [Contact.jsx:119-125](file://biryanibox-frontend/src/pages/Contact.jsx#L119-L125)

### Form Submission Process to Backend APIs
Submission flow:
- On submit, the component prevents default form behavior and clears previous errors.
- It validates required fields locally.
- It sets a sending status and calls `contactAPI.send()` with the form payload.
- On success, it switches to a success view.
- On failure, it resets status to idle and displays the error message.

Backend behavior:
- The route validates that name and email are present.
- It converts optional date and guest count to appropriate types.
- It creates a contact message record and notifies active owners/managers.
- It returns a 201 response with success data.

```mermaid
flowchart TD
Start(["Submit"]) --> CheckRequired["Check name, email, message not empty"]
CheckRequired --> |Missing| ShowError["Show error and stop"]
CheckRequired --> |OK| SetSending["Set status = sending"]
SetSending --> CallAPI["Call contactAPI.send()"]
CallAPI --> Success{"Server returned 201?"}
Success --> |Yes| ShowSuccess["Show success view"]
Success --> |No| ResetIdle["Reset status to idle"]
ResetIdle --> ShowError
```

**Diagram sources**
- [Contact.jsx:48-70](file://biryanibox-frontend/src/pages/Contact.jsx#L48-L70)
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)

**Section sources**
- [Contact.jsx:48-70](file://biryanibox-frontend/src/pages/Contact.jsx#L48-L70)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)

### Success and Error Handling
- Success: After a successful POST, the component shows a confirmation screen with a thank-you message and an option to send another message.
- Error: If the server returns an error or throws, the component resets the status and displays the error message below the form.

**Section sources**
- [Contact.jsx:48-70](file://biryanibox-frontend/src/pages/Contact.jsx#L48-L70)
- [Contact.jsx:133-146](file://biryanibox-frontend/src/pages/Contact.jsx#L133-L146)
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)

### Business Hours and Location Information
Business hours are shown in the opening hours card:
- Weekday schedule
- Weekend schedule

Location information includes the physical address. Directions are not embedded; users can use the provided address to find directions externally.

**Section sources**
- [Contact.jsx:27-31](file://biryanibox-frontend/src/pages/Contact.jsx#L27-L31)
- [Contact.jsx:9-14](file://biryanibox-frontend/src/pages/Contact.jsx#L9-L14)

### Responsive Design for Mobile Contact Forms
The layout uses a grid that stacks on smaller screens and expands to a two-column layout on larger screens:
- Left column contains contact cards.
- Right column contains the form.
- Input fields adapt to full width on mobile and split into two columns on small screens.

**Section sources**
- [Contact.jsx:92-94](file://biryanibox-frontend/src/pages/Contact.jsx#L92-L94)
- [Contact.jsx:157-183](file://biryanibox-frontend/src/pages/Contact.jsx#L157-L183)

### Accessibility Features for Screen Readers
Accessibility-related attributes used:
- Inputs have `type` attributes (`text`, `email`, `date`, `number`) which improve semantics and keyboard behavior.
- Placeholders provide hints but should not replace labels for full accessibility.
- Buttons and links have visible text and icons.

Recommendations for further improvement:
- Add explicit `<label>` elements associated with each input using `htmlFor` and `id`.
- Add `aria-describedby` for error messages when available.
- Ensure focus management when switching between form and success states.

[No sources needed since this section provides general guidance]

### Spam Prevention Measures and Rate Limiting
Current implementation:
- Frontend performs basic required-field validation.
- Backend requires name and email and sanitizes optional fields.
- There is no explicit spam detection (e.g., CAPTCHA) or rate limiting in the contact route or API client.

Recommendations:
- Add server-side rate limiting per IP or email domain.
- Integrate a spam protection mechanism such as a token-based challenge or honeypot field.
- Enforce stricter email format validation if needed.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The Contact page depends on:
- Local state for form values and submission status.
- The shared API client for contacting the backend.
- The backend contact route for persistence and notification.

```mermaid
graph LR
CF["Contact.jsx"] --> AC["api.js<br/>contactAPI"]
AC --> BE["routes/contact.js"]
BE --> PR["Prisma<br/>contactMessage"]
```

**Diagram sources**
- [Contact.jsx:1-7](file://biryanibox-frontend/src/pages/Contact.jsx#L1-L7)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:1-9](file://biryanibox-backend/routes/contact.js#L1-L9)

**Section sources**
- [Contact.jsx:1-7](file://biryanibox-frontend/src/pages/Contact.jsx#L1-L7)
- [api.js:230-236](file://biryanibox-frontend/src/services/api.js#L230-L236)
- [contact.js:1-9](file://biryanibox-backend/routes/contact.js#L1-L9)

## Performance Considerations
- The form is lightweight and does not fetch external resources during submission.
- Backend operations are synchronous from the request perspective and return promptly.
- Avoid heavy animations or large images on the contact page to keep mobile performance smooth.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Missing required fields: Ensure name, email, and message are filled before submitting.
- Invalid email format: Use a valid email address; the browser enforces basic email syntax.
- Network errors: Check connectivity and backend availability; the UI will show the error message.
- Server validation errors: The backend returns a 400 if name or email is missing; correct the payload accordingly.

**Section sources**
- [Contact.jsx:48-70](file://biryanibox-frontend/src/pages/Contact.jsx#L48-L70)
- [contact.js:13-19](file://biryanibox-backend/routes/contact.js#L13-L19)

## Conclusion
The Contact page provides a clear, accessible form for visitors to reach out, with essential contact details and business hours. Validation ensures required fields are present, and the backend persists messages and notifies staff. For production hardening, consider adding rate limiting and spam prevention, along with improved label associations for better screen reader support.