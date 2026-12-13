---
kind: business_term
name: Business Glossary
category: business_term
scope:
    - '**'
---

### Biryani Box
- Definition：The restaurant management system built by this repository — an ordering, reservation, catering, gift-card, loyalty, kitchen/delivery, and staff-management platform for a Biryani Box restaurant.
- Aliases：biryanibox、biryanibox-backend、biryanibox-frontend、AOTMS

### Owner
- Definition：Top-level admin role in the system with full access to all modules (users, menu, orders, kitchen, dashboard, etc.). Seed account: owner@biryanibox.com.
- Aliases：owner role

### Manager
- Definition：Restaurant manager role with operational access (menu, orders, reservations, deliveries, etc.) but below Owner. Seed account: manager@biryanibox.com.
- Aliases：manager role

### Waiter
- Definition：Front-of-house role used for POS/table-side ordering and table management. Seed account: waiter@biryanibox.com.
- Aliases：waiter role

### Delivery
- Definition：Role assigned to delivery personnel who manage deliveries and related routes. Seed account: delivery@biryanibox.com.
- Aliases：delivery role

### Customer
- Definition：End-user role that places orders, manages cart/checkout, views order history, and interacts with loyalty/gift cards. Seed account: customer@biryanibox.com.
- Aliases：customer role

### bb_token
- Definition：Client-side storage key holding the JWT bearer token returned by `/api/auth/login`; attached as `Authorization: Bearer <token>` on every protected request.
- Aliases：JWT token、bearer token

### bb_user
- Definition：Client-side storage key holding the serialized user object returned by login, stored alongside `bb_token`.
- Aliases：user session

### SEED_ALLOW_DESTRUCTIVE
- Definition：Environment flag required to run `node utils/seed.js`; seeder truncates demo tables, so the flag must be explicitly set to opt into destructive seeding.
- Aliases：seed flag
