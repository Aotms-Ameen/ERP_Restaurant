---
kind: external_dependency
name: Resend — transactional email delivery API
slug: resend
category: external_dependency
category_hints:
    - vendor_identity
scope:
    - '**'
---


- Role: outbound transactional email (notifications, order confirmations, etc.) from the Express server.
- Integration point: `services/notify.js` / `utils/notify.js` reads `RESEND_API_KEY` and sends via the Resend SDK; no SMTP is used for this path.
- Note: an older Gmail SMTP path (`SMTP_HOST=smtp.gmail.com`, `SMTP_USER`, `SMTP_PASS`) still exists in `.env` but Resend is the active vendor for email sending.