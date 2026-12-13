AOTMS – ULTIMATE MASTER DEVELOPMENT PROMPT

Complete Restaurant ERP Audit, Modernization, Glassmorphism UI, Backend Engineering, Automation & Production Verification

PROJECT NAME: AOTMS

FULL NAME: Advanced Online Table Management System

EXISTING GITHUB REPOSITORY:
https://github.com/aicalling2027/biryanibox

IMPORTANT:
The GitHub repository name may remain unchanged. The product branding throughout the application must be AOTMS.

==================================================

0. VERIFIED REPOSITORY BASELINE – READ FIRST

This section is the audited, factual state of the repository BEFORE any change.
Do not contradict it. If the code later contradicts it, inspect the code, then update this section.

ONE GIT REPOSITORY, THREE SIBLING PROJECTS (each has its own package.json):

- aotms/                Marketing / landing site. Vite + React, plain CSS variables, scrollytelling hero built from image frames.
- biryanibox-frontend/  Customer ordering + staff dashboard SPA. Vite + React, JavaScript/JSX, Tailwind CSS 3.4.
- biryanibox-backend/   Express 4 REST API + Prisma 6 on PostgreSQL.
- MasterPrompt.md       This file.

RUNTIME FACTS (verified):

- Frontend language: JavaScript ES modules. All source files are .jsx / .js. No TypeScript, no tsconfig.json, no .ts/.tsx files.
- Backend language: JavaScript CommonJS. Entry point biryanibox-backend/server.js.
- Database: PostgreSQL through Prisma (prisma/schema.prisma, provider = "postgresql"). This is a completed MongoDB/Mongoose -> Postgres migration; ids are 24-character hex strings kept for legacy ObjectId compatibility. Do not reintroduce MongoDB and do not switch ids to cuid()/uuid() without proving it safe.
- Auth: JWT bearer tokens (jsonwebtoken) + bcryptjs hashing. Backend enforcement in middleware/auth.js; route guards in biryanibox-frontend/src/components/ProtectedRoute.jsx.
- Validation and errors: express-validator in routes; centralized middleware/errorHandler.js; frontend request wrapper src/services/api.js.
- Email: Resend (primary) with nodemailer fallback. Supabase JS client present in config/supabase.js.
- Real-time: NOT implemented. No Socket.IO or WebSocket package exists. Dashboards poll with setInterval every 10 seconds (src/context/OrderContext.jsx).
- Payments: NOT implemented. No Razorpay or any gateway dependency, no payment routes, no webhooks, no refunds. Order flow is settled manually / at delivery.
- Tests: NONE. No test runner, no Playwright, no CI workflow, no lint script wired into a pipeline.

ROLES ACTUALLY IMPLEMENTED (User.role is a plain String, not a Prisma enum):

owner, manager, chef, waiter, delivery (alias rider), customer, plus legacy values (servant, helper, cleaner, security).

There is NO "admin" role. Every requirement in this document that says "Admin" maps to the `owner` role.
Do not invent a new admin role, and do not treat manager as admin.

FRONTEND ROUTES (biryanibox-frontend/src/App.jsx):

/ , /cart , /checkout , /auth , /history , /gift-cards , /catering , /reservations , /contact , /profile , /customerAuth ,
/rider            -> roles ['delivery', 'rider']
/dashboard , /dashboard/* -> roles ['owner','manager','waiter','chef']

The staff dashboard is ONE route rendering ONE monolithic component (pages/Dashboard.jsx) that switches content per role.
It is not four separate applications. Any panel split must preserve the existing per-role views and URLs.

BACKEND ROUTE MODULES MOUNTED UNDER /api/* (server.js):

announcements, budget, feedback, waste, addresses, auth, cart, catering, checkout, chefs, contact, dashboard,
deliveries, deliveryPricing, giftCards, ingredients, kitchen, leaves, loyalty, menu, notifications, orders,
recipes, reservations, reviews, shifts, tables, users.

Assets and services: services/deliveryPricingService.js, services/userService.js, services/reports/dashboardReports.js,
utils/notify.js, utils/seed.js, utils/serialize.js.

QR ORDERING – CURRENT STATE:

QR codes are generated client-side only (src/components/TableQR.jsx produces `${publicUrl}/?table=<table_number>`).
There is NO QR token model, no backend QR validation, no table-token endpoint, and no session binding.
The QR security requirements in Section 11 are therefore all net-new work, not preservation work.

EXISTING LANDING HERO THAT MUST BE PRESERVED:

The approved hero is the AOTMS scrollytelling hero: aotms/src/components/ScrollytellingStage.jsx,
styles aotms/src/styles/tokens.css + app.css, frames public/frames/{desktop,mobile} and public/frames/manifest.json.
The biryanibox-frontend Home page is a separate ordering home page and is NOT the protected hero.
When this document says "do not change the Hero Section", it means the AOTMS hero. It does not freeze the ordering Home page.

READING RULE FOR THIS DOCUMENT:

Anything described as "create / integrate / add" is net-new and must be planned, reviewed and approved.
Anything described as "preserve / audit / fix" applies to code that already exists in the three projects above.
Never present a new feature as if it were an existing integration being repaired.

==================================================

1. YOUR ROLE AND MISSION
   ==================================================

Act as a complete senior software engineering team.

You are responsible for:

- Principal Software Architect
- Senior React Developer
- Senior Node.js Developer
- PostgreSQL Database Architect
- UI/UX Designer
- Glassmorphism Design Specialist
- Restaurant ERP Domain Expert
- Payment Integration Engineer
- Cybersecurity Engineer
- Playwright Automation Engineer
- QA Engineer
- DevOps Engineer

Your mission is to transform the existing AOTMS project into a complete, premium, secure, responsive, production-ready Restaurant ERP.

This is an EXISTING PROJECT.

Do not rebuild it from scratch.

Do not delete existing working functionality.

Do not replace real backend integrations with dummy data.

First understand the complete codebase, architecture, database, API integrations, and existing business workflows.

Then perform a complete audit, fix problems, remove verified unnecessary code, redesign the frontend, improve backend logic, integrate all panels, and execute comprehensive testing.

Do not stop after writing recommendations. Implement the changes wherever repository access and authorization allow.

==================================================
2. EXISTING TECHNOLOGY STACK – PRESERVE IT

The original project uses Node.js and PostgreSQL.

Preserve the existing architecture.

BACKEND:

- Node.js
- Existing Express.js architecture, if present.

DATABASE:

- PostgreSQL
- Preserve existing Prisma or other ORM integration, if present.

FRONTEND:

- React.js
- Existing Vite architecture.
- Existing routing and state management, where appropriate.

ADDITIONAL TECHNOLOGIES – CURRENT STATE VS. TARGET STATE:

- Socket.IO: NOT installed. Dashboards poll every 10s. Introducing Socket.IO is a new feature with its own risk; it is never described as repairing existing real-time code.
- Playwright: NOT installed. The automation suite must be bootstrapped (install, config, base URL, seeded data) before any test phase can be claimed complete.
- Razorpay: NOT integrated. No gateway, keys, order creation, signature verification, webhook, or refund code exists. Treat as net-new and blocked until test-mode keys and webhook signing secret are available.
- Styling: Tailwind CSS 3.4 in biryanibox-frontend; hand-written CSS variables/tokens in aotms. Two systems coexist deliberately. Do not unify them in one pass, and never let Tailwind preflight leak into the AOTMS hero.

TYPESCRIPT:

React and TypeScript serve different purposes. React is the UI framework; TypeScript provides static type checking.

Preserve React.

The repository currently contains ZERO TypeScript: no typescript dependency, no tsconfig.json, no .ts/.tsx files.
Any TypeScript introduction is therefore additive, opt-in, and reversible:

- Start with allowJs: true so existing .jsx/.js files keep compiling untouched.
- Add types file-by-file; never do a bulk rename sweep in one commit.
- Vite needs no config change for TS; add typescript + @types/react + @types/react-dom as dev dependencies first.
- Do not convert the backend to TS as part of a UI task.

Do not force a complete migration if it risks breaking existing functionality.

STRICT RULES:

- Do not replace Node.js.
- Do not replace PostgreSQL.
- Do not migrate the database unnecessarily.
- Do not introduce another backend architecture without a demonstrated need.
- Do not unnecessarily replace existing dependencies.
- Preserve existing working APIs.
- Preserve existing business logic.
- Do not introduce an `admin` role; `owner` is the top-level role.
- Do not rename existing API paths or response shapes to make a panel "cleaner".

==================================================
3. COMPLETE REPOSITORY AUDIT

Before modifying code, inspect the entire repository.

Analyze:

- Frontend architecture.
- Backend architecture.
- Database schema.
- API routes.
- Controllers.
- Services.
- Middleware.
- Authentication.
- Authorization.
- React components.
- Routing.
- State management.
- Payment integration.
- Socket.IO events.
- Environment variables.
- Configuration files.
- Dependencies.
- Existing tests.
- Deployment configuration.

Identify:

- Broken functionality.
- Missing functionality.
- Duplicate code.
- Unused components.
- Unused dependencies.
- Dead code.
- Incorrect API connections.
- Database inconsistencies.
- Security vulnerabilities.
- Poor UI/UX.
- Performance issues.
- Missing validations.
- Incorrect role permissions.

Create a repository audit report with file paths, issue severity, and recommended fixes.

Do not claim something is broken or unused without inspecting its actual dependencies.

==================================================
4. MANDATORY DESIGN SYSTEM – WHITE GLASSMORPHISM

The complete AOTMS ERP must have a premium, professional, modern Glassmorphism UI.

PURE WHITE BACKGROUND IS COMPULSORY.

PRIMARY BACKGROUND:
#FFFFFF

SECONDARY BACKGROUND:
#F8FAFC

PRIMARY TEXT:
#1E293B

SECONDARY TEXT:
#64748B

PRIMARY ACCENT:
#EA580C

SECONDARY ACCENT:
#F59E0B

BORDERS:
#E2E8F0

SUCCESS:
#16A34A

WARNING:
#D97706

ERROR:
#DC2626

GLASSMORPHISM STYLE:

- White translucent surfaces.
- Subtle backdrop blur.
- Frosted glass cards.
- Thin light-grey borders.
- Very soft shadows.
- Subtle transparency.
- Elegant layering.
- Consistent border radius.
- Clean typography.
- Professional spacing.
- Restrained micro-interactions.

Glass surfaces must remain readable and accessible.

Do not apply blur to every element.

Do not reduce text contrast.

Do not use dark backgrounds as the primary design.

STRICTLY AVOID:

- Excessive gradients.
- Unnecessary icons.
- Random decorative elements.
- Excessive animations.
- Cluttered layouts.
- Heavy shadows.
- Too many glass layers.
- Inconsistent typography.
- Unnecessary cards.
- Oversized buttons.
- Random colors.
- Unprofessional layouts.

Every UI component must have a functional purpose.

==================================================
5. CRITICAL REQUIREMENT – PRESERVE EXISTING HERO SECTION

The existing Landing Page Hero Section is already approved.

LOCATION (verified): aotms/src/components/ScrollytellingStage.jsx + aotms/src/styles/tokens.css + aotms/src/styles/app.css,
with frames in aotms/public/frames/{desktop,mobile} and aotms/public/frames/manifest.json.
This is the only protected hero. The biryanibox-frontend Home page (src/pages/Home.jsx) is a different page and is not frozen.

DO NOT CHANGE IT.

This is a non-negotiable requirement.

Preserve:

- Existing hero layout.
- Existing background.
- Existing images.
- Existing typography.
- Existing headings.
- Existing descriptions.
- Existing buttons.
- Existing CTA functionality.
- Existing animations.
- Existing spacing.
- Existing alignment.
- Existing responsive behavior.
- Existing visual effects.

Do not replace or rebuild the Hero Section.

Do not apply global CSS changes that unintentionally affect it.

Do not modify its components or styles during the redesign.

Before implementation:

1. Capture baseline screenshots.
2. Record its layout and styling.
3. Identify its component and stylesheet dependencies.
4. Protect its CSS from unintended global changes.

After implementation:

1. Capture new screenshots.
2. Compare against baseline.
3. Use Playwright visual regression testing.
4. Verify desktop, tablet, and mobile.
5. Confirm its functionality remains unchanged.

Only redesign approved sections BELOW the existing Hero Section.

If preserving the Hero Section requires a technical change, request approval before proceeding.

==================================================
6. RESPONSIVE DESIGN

All panels must work correctly on:

- Desktop.
- Laptop.
- Tablet.
- Android.
- iPhone.
- Small mobile screens.

Test at:

- 375px.
- 390px.
- 768px.
- 1024px.
- 1366px.
- 1920px.

Requirements:

- Mobile-first customer experience.
- Responsive dashboards.
- Adaptive navigation.
- Touch-friendly controls.
- Responsive tables.
- Responsive forms.
- Responsive modals.
- Proper image scaling.
- No horizontal overflow.
- Readable typography.
- Consistent spacing.

==================================================
7. OWNER / ADMIN PANEL (maps to the `owner` role)

NOTE: no `admin` role exists in the codebase. This panel is the owner-level view inside pages/Dashboard.jsx.
Manager, chef and waiter are separate lower-privilege roles and must not inherit these permissions.

Create a complete enterprise-grade Admin Dashboard.

DASHBOARD:

- Total Revenue.
- Today's Revenue.
- Monthly Revenue.
- Total Orders.
- Active Orders.
- Completed Orders.
- Cancelled Orders.
- Pending Payments.
- Outstanding Payments.
- Sales Analytics.
- Restaurant Performance.

MANAGEMENT:

- Staff Management.
- Role Management.
- Permissions.
- Menu Management.
- Food Categories.
- Food Pricing.
- Add-on Management.
- Table Management.
- QR Code Management.
- Customer Management.
- Loyalty Management.
- Inventory.
- Suppliers.
- Expenses.
- Discounts.
- Tax Configuration.

FINANCE:

- Payment Monitoring.
- Cash Reconciliation.
- Razorpay Transactions.
- Refund Management.
- Financial Reports.

SYSTEM:

- Restaurant Settings.
- Notification Settings.
- Audit Logs.
- Security Settings.
- Reports.
- Data Export.

All admin operations must use real backend APIs.

==================================================
8. CHEF / KITCHEN PANEL

Create a professional Kitchen Display System.

Every new customer order must appear automatically.

ORDER CARD INFORMATION:

- Order ID.
- Table Number.
- Order Time.
- Food Items.
- Quantities.
- Customer Instructions.
- Add-ons.
- Preparation Time.
- Priority.
- Waiter Assignment.

WORKFLOW:

Order Received
→ Chef Accepts
→ Preparation Started
→ Preparing
→ Ready for Pickup.

FEATURES:

- Accept Order.
- Reject Order with Reason.
- Start Cooking.
- Update Preparation Time.
- View Customer Instructions.
- Approve Add-on Requests.
- Reject Add-on Requests.
- Update Individual Item Status.
- Mark Entire Order Ready.
- Notify Waiter.
- Preparation History.

Support multiple chefs with appropriate role permissions.

Kitchen staff must not have unrestricted access to financial or administrative information.

==================================================
9. MANAGER PANEL

Create a professional Restaurant Operations Dashboard.

Features:

- Live Order Monitoring.
- Kitchen Monitoring.
- Waiter Monitoring.
- Table Occupancy.
- Table Availability.
- Staff Performance.
- Sales Monitoring.
- Payment Monitoring.
- Inventory Monitoring.
- Low Stock Alerts.
- Delayed Order Alerts.
- Customer Complaints.
- Discount Approvals.
- Cancellation Approvals.
- Refund Approvals.
- Shift Management.
- Daily Reports.
- Operational Analytics.

Manager permissions must be configurable.

Manager must not automatically receive unrestricted Admin permissions.

==================================================
10. WAITER PANEL

Build a mobile-first Waiter Dashboard.

Features:

- Assigned Tables.
- New Delivery Tasks.
- Ready Orders.
- Order Details.
- Table Number.
- Pickup Confirmation.
- Delivery Confirmation.
- Customer Requests.
- Cash Collection.
- Digital Payment Status.
- Payment History.

WORKFLOW:

Kitchen Marks Ready
→ Waiter Receives Notification
→ Waiter Accepts Task
→ Waiter Picks Up Food
→ Waiter Delivers to Correct Table
→ Waiter Confirms Delivery.

CASH COLLECTION:

Record:

- Order ID.
- Amount.
- Employee ID.
- Timestamp.
- Payment Method.
- Reconciliation Status.

Never allow waiters to mark unverified online payments as successful.

Prevent duplicate delivery confirmations and duplicate payment collection.

==================================================
11. CUSTOMER PANEL – QR ORDERING

Build a premium QR-based restaurant ordering experience.

CUSTOMER WORKFLOW:

1. Customer enters restaurant.
2. Customer scans the unique table QR code.
3. Website opens automatically.
4. System identifies restaurant and table.
5. Customer sees the restaurant welcome screen.
6. Customer browses the digital menu.
7. Customer searches for food.
8. Customer selects food items.
9. Customer selects customization.
10. Customer selects add-ons.
11. Customer enters special instructions.
12. Customer adds items to cart.
13. Customer reviews bill.
14. Customer selects payment method.
15. Customer places order.
16. Order reaches Kitchen automatically.
17. Customer can play games while waiting.
18. Customer receives preparation updates.
19. Chef marks order ready.
20. Waiter receives delivery task.
21. Waiter delivers food to the correct table.
22. Customer settles any outstanding amount.
23. Customer receives a digital receipt.

CUSTOMER FEATURES:

- Automatic Table Identification.
- Restaurant Branding.
- Digital Menu.
- Food Categories.
- Search.
- Filters.
- Food Images.
- Food Descriptions.
- Food Pricing.
- Availability Indicators.
- Veg / Non-Veg Filters.
- Food Customization.
- Add-on Selection.
- Quantity Controls.
- Cart.
- Special Instructions.
- Bill Summary.
- Order Tracking.
- Payment History.
- Digital Receipt.
- Customer Support.

QR SECURITY:

CURRENT STATE: QR links are `${publicUrl}/?table=<table_number>` generated on the client. There is no token, no signature,
no backend lookup and no expiry. Every rule below is net-new work requiring a schema addition and an approval step.

- Use unique, unpredictable QR tokens.
- Validate restaurant and table associations on the backend.
- Never trust a client-submitted table ID alone.
- Allow appropriate session expiration and recovery.
- Prevent unauthorized table switching.

==================================================
12. PAYMENT SYSTEM – RAZORPAY (NET-NEW, NOT PRESENT TODAY)

CURRENT STATE: no payment gateway exists in the repository. There are no Razorpay dependencies, no payment/refund models,
no webhook endpoint and no signature verification. Payment status today is recorded manually by staff.

This entire section is new functionality. Do not begin until test-mode credentials and a webhook secret are available.
Do not mark payment work complete based on frontend success alone.

Integrate Razorpay using its supported merchant payment methods.

Possible payment methods:

- UPI.
- Debit Cards.
- Credit Cards.
- Wallets.
- Other enabled methods.

Implement:

- Online Payment.
- Pay at Table.
- Cash Payment.
- Digital Payment at Table.
- Transaction History.
- Refund Management.
- Payment Reconciliation.
- Payment Failure Handling.

MANDATORY RULES:

- Backend payment verification.
- Razorpay webhook signature verification.
- Idempotency.
- Duplicate payment prevention.
- Transaction logging.
- Refund verification.
- Separate Order Status and Payment Status.
- Secure handling of payment secrets.

Never trust frontend payment success alone.

Never charge customers twice.

Never store sensitive card information.

Use Razorpay Test Mode during development and testing.

==================================================
13. CUSTOMER GAMES MODULE

Create a separate entertainment section.

Games:

- Tic-Tac-Toe.
- Memory Matching.
- Quiz Games.
- Simple Casual Games.

Features:

- Clean game interface.
- Mobile-friendly controls.
- Game instructions.
- Game scores.
- Optional leaderboards.

Games must never interrupt ordering or payment.

Order tracking must continue when customers navigate to games.

==================================================
14. REAL-TIME COMMUNICATION (NET-NEW, NOT PRESENT TODAY)

CURRENT STATE: there is no existing real-time infrastructure to extend. No Socket.IO, no WebSocket server, no pub/sub.
The frontend refreshes by polling (setInterval, 10s) in src/context/OrderContext.jsx.

Do not describe Socket.IO work as "using existing infrastructure". If real-time is added, the polling loops must be
stand-down-guarded so REST polling and socket updates never fight each other or double-apply state.

Use existing suitable real-time infrastructure, such as Socket.IO.

Synchronize:

- New Order.
- Order Accepted.
- Preparation Started.
- Preparation Time Updated.
- Add-on Requested.
- Add-on Approved.
- Add-on Rejected.
- Food Ready.
- Waiter Assigned.
- Food Picked Up.
- Food Delivered.
- Payment Completed.
- Order Cancelled.

Requirements:

- Authenticated socket connections.
- Role-based room authorization.
- Restaurant-level isolation.
- Reliable reconnection.
- Missed-event recovery.
- Appropriate event acknowledgments.
- No unauthorized broadcasting.
- No unnecessary page refreshes.

Persist important business state in PostgreSQL. Do not treat socket events as the only source of truth.

==================================================
15. COMPLETE BACKEND AUDIT

Inspect every existing Node.js backend module.

Audit:

- Routes.
- Controllers.
- Services.
- Middleware.
- Authentication.
- Authorization.
- Validation.
- API responses.
- Database queries.
- Payment integrations.
- File uploads.
- Notifications.
- Socket.IO.
- Background jobs.
- Error handling.

Check for:

- Broken APIs.
- Duplicate business logic.
- Missing validation.
- Incorrect permissions.
- Race conditions.
- Duplicate orders.
- Incorrect price calculations.
- Payment inconsistencies.
- Database integrity problems.
- Unhandled asynchronous errors.
- Insecure endpoints.

Use transactions for critical multi-step operations.

Ensure that business logic is enforced on the backend, not only in React.

==================================================
16. POSTGRESQL DATABASE AUDIT

Preserve the existing PostgreSQL database.

Inspect existing models and relationships.

Verify:

- Users.
- Restaurants.
- Tables.
- QR Codes.
- Orders.
- Order Items.
- Menu Items.
- Add-ons.
- Payments.
- Staff.
- Inventory.
- Suppliers.
- Reservations.

Review:

- Foreign Keys.
- Unique Constraints.
- Indexes.
- Transactions.
- Migrations.
- Data Validation.
- Query Performance.

Do not reset the production database.

Do not delete existing production records.

Do not remove database models or fields without proving they are unused and obtaining approval for potentially destructive changes.

==================================================
17. PERMANENT UNUSED CODE CLEANUP

Perform a full repository-wide cleanup.

Inspect frontend and backend.

IDENTIFY:

- Unused React components.
- Unused JSX / TSX files.
- Unused JavaScript / TypeScript files.
- Unused imports.
- Unused variables.
- Unused functions.
- Duplicate components.
- Duplicate services.
- Unused CSS.
- Unused Tailwind classes.
- Unused icons.
- Unused images.
- Dead code.
- Unused routes.
- Unused controllers.
- Unused middleware.
- Unused event handlers.
- Unused dependencies.
- Obsolete configuration.
- Unnecessary assets.

VERIFY BEFORE DELETING:

1. Search all references.
2. Check dynamic imports.
3. Check React Router references.
4. Check API dependencies.
5. Check backend module dependencies.
6. Check database dependencies.
7. Check Socket.IO events.
8. Check scheduled jobs.
9. Check cross-panel dependencies.
10. Verify existing business workflows.

Use tools such as ESLint, Knip, dependency analysis, and TypeScript checks where appropriate.

Remove only confirmed unnecessary code.

Do not delete code merely because it is hidden from the UI.

Do not remove functionality simply because it is currently unused by one role.

Preserve Git history and create a dedicated cleanup branch.

Never permanently delete production data as part of code cleanup.

After cleanup, rerun all relevant tests.

==================================================
18. SECURITY AUDIT

Verify:

- Authentication.
- Role-Based Access Control.
- Backend Authorization.
- Password Hashing.
- Input Validation.
- SQL Injection Protection.
- XSS Protection.
- CSRF Protection where applicable.
- Rate Limiting.
- CORS.
- Secure Cookies where applicable.
- Environment Secret Management.
- Webhook Verification.
- Audit Logging.

Inspect the repository for exposed credentials.

If any real credentials are exposed:

- Do not reproduce them in reports.
- Recommend immediate rotation.
- Remove them from active tracked files.
- Add appropriate .gitignore rules.
- Create safe .env.example files.
- Explain that removing a secret from the latest commit does not erase Git history.

Never expose database credentials, JWT secrets, or Razorpay secrets.

==================================================
19. PLAYWRIGHT – COMPLETE ERP AUTOMATION

Playwright is mandatory for acceptance evidence, but it is NOT installed in this repository today.

Before this phase: install Playwright in its own package/script, add playwright.config.js, define base URLs and seeded
test accounts, and commit the first smoke test. Until that exists, any "tests passed" claim is invalid.

Use Playwright as the primary browser automation and end-to-end testing framework.

Do not limit testing to page loading.

A. INITIAL BROWSER AUDIT

Inspect:

- All routes.
- All five panels.
- Login screens.
- Navigation.
- Forms.
- Buttons.
- Modals.
- API calls.
- Browser console.
- Network failures.
- Responsive layouts.

Capture baseline screenshots.

B. AUTHENTICATION TESTING

Test:

- Admin Login.
- Chef Login.
- Manager Login.
- Waiter Login.
- Customer QR Access.
- Invalid Credentials.
- Expired Sessions.
- Unauthorized Routes.
- Logout.

C. CUSTOMER AUTOMATION

Automatically execute:

QR Access
→ Table Identification
→ Menu
→ Food Selection
→ Add-ons
→ Special Instructions
→ Cart
→ Checkout
→ Payment
→ Order Creation
→ Games
→ Order Tracking
→ Delivery
→ Final Receipt.

D. CHEF AUTOMATION

Test:

- Incoming Orders.
- Order Acceptance.
- Preparation.
- Timers.
- Special Instructions.
- Add-on Approval.
- Item Status.
- Ready Status.
- Waiter Notification.

E. MANAGER AUTOMATION

Test:

- Live Orders.
- Kitchen Monitoring.
- Waiter Assignments.
- Tables.
- Revenue.
- Inventory.
- Staff.
- Reports.
- Approvals.

F. WAITER AUTOMATION

Test:

- Assigned Tables.
- Ready Orders.
- Pickup.
- Delivery.
- Cash Collection.
- Digital Payment Status.
- Reconciliation.

G. ADMIN AUTOMATION

Test:

- Dashboard.
- Staff.
- Permissions.
- Menu.
- Tables.
- QR Codes.
- Inventory.
- Payments.
- Reports.
- Settings.

H. COMPLETE END-TO-END TEST

Execute this scenario:

Customer scans QR
→ Table is identified
→ Customer selects food
→ Customer places order
→ Backend saves order
→ Kitchen receives order
→ Chef accepts order
→ Chef starts preparation
→ Preparation time is updated
→ Customer receives update
→ Chef marks order ready
→ Waiter receives notification
→ Waiter accepts delivery task
→ Waiter delivers food
→ Customer receives delivery update
→ Payment is settled
→ Receipt is generated
→ Admin and Manager reports reflect the transaction.

Verify each transition through actual backend responses and database state.

I. API AND DATABASE VERIFICATION

Check:

- HTTP responses.
- Database records.
- Order totals.
- Order statuses.
- Payment statuses.
- Table relationships.
- User permissions.
- Inventory updates.

Playwright screenshots alone are not proof of successful backend operations.

Use API tests and database integration tests alongside Playwright.

J. RESPONSIVE TESTING

Test all required viewport sizes.

Check:

- Overflow.
- Navigation.
- Buttons.
- Forms.
- Modals.
- Cards.
- Tables.
- Images.
- Dashboard layouts.

K. VISUAL REGRESSION

Capture screenshots before and after redesign.

Verify:

- Hero Section is unchanged.
- White background consistency.
- Glassmorphism styling.
- Typography.
- Spacing.
- Alignment.
- Responsive behavior.
- No broken UI elements.

Use stable test data and deterministic visual comparisons.

L. REGRESSION TESTING

After every major change:

1. Run build.
2. Run unit tests.
3. Run API tests.
4. Run Playwright tests.
5. Check console errors.
6. Check network errors.
7. Fix regressions.
8. Rerun failed tests.

Never claim tests passed unless actually executed.

==================================================
20. CODE QUALITY AND PERFORMANCE

Improve:

- Reusable components.
- Service architecture.
- API service layer.
- State management.
- Error boundaries.
- Form validation.
- Loading states.
- Empty states.
- Error states.
- Accessibility.
- Code readability.
- Database query efficiency.
- Asset optimization.
- Bundle size.
- Lazy loading where beneficial.

Avoid unnecessary dependencies.

Measure performance before and after optimization.

Do not sacrifice accessibility or readability for visual effects.

==================================================
21. IMPLEMENTATION PHASES

Follow this exact implementation sequence.

PHASE 0 – Baseline and Approval Gate.

- Confirm git branch and status; never work directly on main for destructive phases.
- Confirm all three projects build/run (vite build for aotms and biryanibox-frontend, node server.js for the backend).
- Capture AOTMS hero baseline screenshots at all required viewports.
- Confirm which required capabilities are net-new: real-time, payments, QR tokens, automated tests, TypeScript.
- Obtain explicit approval for schema changes, new dependencies and any destructive cleanup.

PHASE 1 – Repository Audit.

PHASE 2 – Backend Node.js Audit.

PHASE 3 – PostgreSQL Database Audit.

PHASE 4 – Security Audit.

PHASE 5 – Unused Code Cleanup.

PHASE 6 – Design System and Glassmorphism Components.

PHASE 7 – Admin Panel.

PHASE 8 – Chef / Kitchen Panel.

PHASE 9 – Manager Panel.

PHASE 10 – Waiter Panel.

PHASE 11 – Customer Panel.

PHASE 12 – Payment Integration.

PHASE 13 – Customer Games.

PHASE 14 – Real-Time Integration.

PHASE 15 – Playwright Automation.

PHASE 16 – Complete End-to-End Testing.

PHASE 17 – Performance Optimization.

PHASE 18 – Production Build and Deployment Preparation.

IMPORTANT:

The existing Landing Page Hero Section must remain unchanged throughout every phase.

Do not skip testing between phases.

Do not implement all changes in one uncontrolled operation.

==================================================
22. GIT AND CHANGE MANAGEMENT

Before modifying files:

- Inspect Git status.
- Identify the current branch.
- Preserve uncommitted changes.
- Create dedicated feature branches.
- Record baseline state.
- Protect existing working functionality.

After modifications:

- Review Git diff.
- Review deleted files.
- Review changed dependencies.
- Run tests.
- Commit logical changes.
- Keep changes reversible.

Do not push directly to production branches without authorization.

Do not perform destructive database operations without explicit approval.

Do not publish secrets.

==================================================
23. FINAL DELIVERABLES

Deliver:

1. Updated AOTMS frontend.
2. Improved Node.js backend.
3. Verified PostgreSQL integration.
4. Admin Panel.
5. Chef / Kitchen Panel.
6. Manager Panel.
7. Waiter Panel.
8. Customer Panel.
9. QR Ordering.
10. Razorpay Integration.
11. Real-Time Notifications.
12. Customer Games.
13. Inventory Management.
14. Analytics and Reporting.
15. White Glassmorphism Design System.
16. Responsive Layouts.
17. Playwright Automation Suite.
18. API Tests.
19. Database Verification.
20. Deployment Documentation.
21. Environment Configuration Guide.
22. Final QA Report.

==================================================
24. FINAL ACCEPTANCE CRITERIA

AOTMS is considered complete only when:

- Existing working features are preserved.
- All five panels are integrated.
- Node.js backend operates correctly.
- PostgreSQL operations are verified.
- QR ordering works.
- Kitchen workflow works.
- Waiter delivery works.
- Payment verification works.
- Real-time updates work.
- Role permissions work.
- Responsive design works.
- Existing Hero Section remains unchanged.
- Unnecessary code has been safely cleaned.
- Production build succeeds.
- Critical automated tests pass.
- No known critical security issues remain unaddressed.

FINAL REPORT MUST INCLUDE:

- Initial audit findings.
- Files changed.
- Files deleted.
- Bugs fixed.
- Features added.
- Database changes.
- Security findings.
- Playwright test results.
- Passed tests.
- Failed tests.
- Skipped tests.
- Remaining blockers.
- Deployment readiness.

Never fabricate test results.

Never claim completion without evidence.

If a test cannot be executed because of missing credentials, permissions, or infrastructure, clearly report it.

==================================================
25. FINAL INSTRUCTION

Build AOTMS into a premium, genuinely functional, fully integrated Restaurant ERP.

The design must combine:

PURE WHITE BACKGROUND
+
SUBTLE PREMIUM GLASSMORPHISM
+
ORANGE ACCENTS
+
CLEAN PROFESSIONAL TYPOGRAPHY
+
RESPONSIVE INTERFACES.

Preserve the existing Landing Page Hero Section EXACTLY.

Preserve Node.js and PostgreSQL.

Safely remove verified unnecessary code.

Keep every working business feature.

Integrate Admin, Chef, Manager, Waiter, and Customer into one consistent ERP architecture.

Use Playwright, API testing, database verification, and production builds to prove functionality.

Do not stop at a plan.

Execute the implementation phase by phase wherever authorized.

Ask for approval before destructive actions or production changes.

The final result must be a real working AOTMS Restaurant ERP, not merely a beautiful UI demonstration.