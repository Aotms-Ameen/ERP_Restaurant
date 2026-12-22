MASTER PROMPT: PROFESSIONAL RESTAURANT ERP – RIDER MOBILE APPLICATION

1. PROJECT OVERVIEW

Develop a professional, modern, scalable and production-ready Rider Mobile Application as part of an existing Restaurant ERP ecosystem.

The application must integrate with the existing Restaurant ERP modules:

1. Waiter Module
2. Manager Module
3. Chef Module
4. Rider Module

The Rider Application must be developed as a separate Flutter mobile application while sharing the existing Firebase backend and database architecture.

Technology Stack

- Frontend: Flutter
- Backend: Firebase
- Database: Cloud Firestore
- Authentication: Firebase Authentication
- Notifications: Firebase Cloud Messaging
- File Storage: Firebase Storage
- Backend Logic: Firebase Cloud Functions
- State Management: Riverpod or Bloc
- Map UI: flutter_map
- Map Data: OpenStreetMap
- GPS Location: Geolocator
- Routing: OSRM or GraphHopper
- Local Storage: Hive or SharedPreferences
- Connectivity: Connectivity Plus

IMPORTANT:
Do not use Google Maps SDK, Google Maps API or Google Maps services.

Use Flutter Map with OpenStreetMap-compatible map tiles and an independent routing service.

Before development, analyze the existing ERP architecture and reuse existing database structures, authentication conventions and order models.

---

2. COMPLETE UI/UX DESIGN SYSTEM

Create a premium, clean, modern and professional food delivery application.

The interface must be simple enough for riders to operate while working outdoors and using their mobile phones with one hand.

2.1 Color Palette

Use the following primary color combination:

- White: #FFFFFF
- Orange: #FF7900
- Black: #171717

Additional colors:

- Light Grey: #F5F5F5
- Dark Grey: #404040
- Success Green: #16A34A
- Error Red: #DC2626
- Warning Orange: #F59E0B
- Border Grey: #E5E5E5

2.2 Color Usage

White:

- Main application background.
- Cards and forms.
- Modal backgrounds.

Orange:

- Primary buttons.
- Accept Delivery.
- Confirm Pickup.
- Complete Delivery.
- Active navigation indicators.
- Important highlights.

Black:

- Headings.
- Primary text.
- Navigation icons.
- Important information.

Green:

- Successful delivery.
- Completed orders.
- Verified payments.

Red:

- Failed deliveries.
- Error messages.
- Cancellation actions.

2.3 Typography

English Font: Inter

Telugu Font: Noto Sans Telugu

Font sizes:

- Main heading: 24px
- Section heading: 18px
- Subheading: 16px
- Body text: 14–16px
- Caption: 12px
- Button text: 15–16px

Use SemiBold and Bold for headings and Medium for important labels.

2.4 Design Guidelines

- Material 3 design.
- Rounded corners between 10px and 16px.
- Consistent padding and margins.
- Reusable UI components.
- Modern outline icons.
- Smooth animations.
- Light theme by default.
- Optional dark theme.
- Responsive layouts.
- Accessible touch targets.
- Clear visual hierarchy.
- Minimal screen clutter.
- Bottom navigation.
- Loading, empty, success and error states.

Avoid unnecessary animations and complicated dashboards.

---

3. APPLICATION SCREENS

Develop the following screens.

3.1 Splash Screen

Include:

- Restaurant brand logo.
- Application name.
- Professional loading animation.
- Firebase initialization.
- Authentication status verification.

3.2 Login Screen

Include:

- Mobile number input.
- Country code selection.
- Send OTP button.
- OTP verification.
- Resend OTP.
- Terms and Conditions.
- Privacy Policy.

3.3 Rider Registration Screen

Collect:

Personal Information:

- Full Name.
- Mobile Number.
- Email Address.
- Profile Photo.
- Date of Birth, if required.
- Residential Address.

Vehicle Information:

- Vehicle Type.
- Vehicle Registration Number.
- Driving Licence Number.
- Vehicle Documents.

Bank Information:

- Account Holder Name.
- Bank Name.
- Account Number.
- IFSC Code.

Documents must be uploaded securely.

Implement field validation, required-field indicators and meaningful error messages.

Use a multi-step registration form instead of displaying all fields on one screen.

3.4 Rider Dashboard

Create a modern dashboard containing:

- Rider Profile.
- Online / Offline Toggle.
- Today's Earnings.
- Completed Deliveries.
- Pending Requests.
- Active Delivery.
- Total Distance Travelled.
- Performance Statistics.
- Notifications.

Use simple cards and large numbers.

Display the most important delivery information at the top.

3.5 Bottom Navigation

Use four main navigation tabs:

1. Home
2. Orders
3. Earnings
4. Profile

Use consistent icons and orange active-state indicators.

---

4. DELIVERY REQUEST MANAGEMENT

Create a complete delivery request module.

Functionalities:

- Receive new delivery requests.
- View Order ID.
- View Restaurant Name.
- View Pickup Address.
- View Customer Address.
- View Pickup Distance.
- View Delivery Distance.
- View Estimated Delivery Time.
- View Delivery Payment.
- Accept Delivery.
- Reject Delivery.
- Request Expiration Timer.
- Automatic Request Expiration.

When a rider receives a delivery request, show a clear request card with:

- Order ID.
- Restaurant information.
- Pickup distance.
- Delivery distance.
- Estimated delivery time.
- Accept button.
- Reject button.

Prevent multiple riders from accepting the same order.

Use Firestore transactions or trusted backend logic for assignment.

---

5. LEAFLET MAP INTEGRATION

This is a core feature of the Rider Application.

Use Flutter Map (flutter_map) with OpenStreetMap-compatible map tiles.

Do not use Google Maps.

5.1 Map Functionalities

Implement:

- Interactive map display.
- Current rider GPS location.
- Restaurant pickup marker.
- Customer delivery marker.
- Route polyline.
- Pickup distance.
- Delivery distance.
- Estimated arrival time.
- Zoom in.
- Zoom out.
- Current location button.
- Recenter map.
- Map loading indicators.
- Location accuracy display.
- GPS permission handling.
- Network failure handling.

5.2 Map Marker Design

Rider Marker:

- Orange circular marker.
- Rider or motorcycle icon.

Restaurant Marker:

- Black marker.
- Restaurant icon.

Customer Marker:

- Distinct destination marker.

Route:

- Clearly visible orange or dark route polyline.

5.3 Routing Integration

Use OSRM or GraphHopper for route calculation.

Functionalities:

- Calculate route from rider to restaurant.
- Calculate route from restaurant to customer.
- Display route distance.
- Display estimated travel time.
- Recalculate route when necessary.
- Handle routing service failures.
- Provide external navigation handoff if needed.

Keep map rendering and route calculation as separate services.

5.4 Map Performance

- Avoid unnecessary map reloads.
- Optimize marker updates.
- Implement permitted tile caching.
- Avoid excessive GPS requests.
- Support poor network connectivity.
- Show the last known rider location when GPS is temporarily unavailable.

5.5 Map Infrastructure

Do not depend on public community tile servers for high-volume commercial production traffic without checking their usage policies.

Use a suitable production tile provider or self-hosted tile infrastructure.

Use appropriate rate limits, caching and attribution.

---

6. LIVE GPS TRACKING

Implement reliable rider location tracking.

Functionalities:

- Current GPS coordinates.
- Live rider movement.
- Background location tracking where permitted.
- Location update intervals.
- Location accuracy.
- Last updated timestamp.
- Location synchronization.
- Manager Dashboard tracking.

Use battery-efficient tracking.

Do not save GPS coordinates to Firestore every second unnecessarily.

Use configurable update intervals and movement-based updates.

Handle:

- GPS disabled.
- Location permission denied.
- Background permission restrictions.
- Poor GPS accuracy.
- Internet disconnection.
- Low battery.

Clearly explain location permissions to riders.

---

7. PICKUP MANAGEMENT

After accepting a delivery:

Display:

- Restaurant Name.
- Restaurant Address.
- Restaurant Contact.
- Order ID.
- Pickup Instructions.
- Navigation Button.

Pickup workflow:

1. Rider reaches restaurant.
2. Rider marks Reached Restaurant.
3. Rider verifies Order ID.
4. Rider verifies Pickup OTP or another approved verification method.
5. Rider checks package quantity.
6. Rider confirms pickup.
7. System updates delivery status.

Allow riders to report:

- Missing Items.
- Damaged Packages.
- Incorrect Order.
- Restaurant Delay.

---

8. DELIVERY MANAGEMENT

After pickup, show customer delivery details.

Include:

- Customer Name.
- Customer Contact.
- Delivery Address.
- Delivery Instructions.
- Customer Location.
- Navigation.
- Call Customer.

Delivery workflow:

1. Rider starts customer navigation.
2. Rider reaches customer location.
3. Rider marks Reached Customer.
4. Customer OTP verification.
5. Optional Proof of Delivery Photo.
6. Confirm Delivery.
7. Update Order Status to Delivered.
8. Update Earnings.
9. Notify Manager.

Implement failed delivery and return-to-restaurant workflows.

Never allow delivery completion without required verification.

---

9. DELIVERY STATUS MANAGEMENT

Use the following status lifecycle:

pending
assigned
accepted
reached_restaurant
picked_up
reached_customer
delivered

Additional exception statuses:

rejected
cancelled
failed
return_initiated
returned

Every status change must be validated on the backend.

Maintain status history with:

- Previous Status.
- New Status.
- Rider ID.
- Timestamp.
- Relevant remarks.

Do not allow unauthorized status changes.

---

10. EARNINGS MODULE

Create an attractive Earnings Dashboard.

Include:

- Today's Earnings.
- Weekly Earnings.
- Monthly Earnings.
- Total Completed Deliveries.
- Delivery Charges.
- Incentives.
- Bonuses.
- Cash Collected.
- Online Payments.
- Pending Settlements.
- Payment History.

Display earnings using simple cards and charts.

Riders must only see their own earnings information.

Manager must have access to authorized financial reports.

---

11. NOTIFICATIONS MODULE

Use Firebase Cloud Messaging.

Notifications should include:

- New Delivery Request.
- Delivery Assigned.
- Order Ready for Pickup.
- Order Cancellation.
- Customer Delivery Update.
- Payment Update.
- Settlement Update.
- Manager Announcement.

Implement:

- Notification history.
- Read / Unread status.
- Notification badge.
- Deep links to relevant screens.
- Sound and vibration preferences.

---

12. SUPPORT AND EMERGENCY MODULE

Implement:

- Contact Manager.
- Customer Contact.
- Report Delivery Issue.
- Report Restaurant Issue.
- Emergency SOS.
- Support Tickets.
- FAQ.
- Support History.

Emergency SOS should provide a clear confirmation flow and notify authorized support personnel.

Do not trigger emergency alerts accidentally.

---

13. ADVANCED ADD-ON FEATURES

Consider the following features:

13.1 Smart Rider Assignment

Assign orders based on:

- Rider availability.
- Rider location.
- Distance.
- Current workload.
- Delivery capacity.

13.2 Multiple Order Delivery

Allow a rider to handle multiple deliveries when operationally appropriate.

Implement:

- Multiple order list.
- Pickup sequence.
- Delivery sequence.
- Combined route.
- Individual order status.

13.3 Rider Performance

Track:

- Completed Deliveries.
- Average Delivery Time.
- Accepted Requests.
- Rejected Requests.
- Failed Deliveries.
- Customer Ratings.
- Attendance.

13.4 Cash Reconciliation

Implement:

- Cash Collected.
- Cash Submitted.
- Pending Cash.
- Cash Difference.
- Manager Verification.

13.5 Shift Management

Implement:

- Start Shift.
- End Shift.
- Working Hours.
- Break Time.
- Shift History.

13.6 Additional Features

- Delivery Heatmap.
- Route Optimization.
- Low Battery Alerts.
- Network Status.
- Offline-aware Actions.
- Rider Attendance.
- Delivery History.
- Customer Feedback.
- Incentive Management.

Develop advanced features only after the core delivery workflow is stable.

---

14. FIREBASE DATABASE ARCHITECTURE

Use Cloud Firestore.

Recommended collections:

riders

Fields:

- riderId
- name
- phone
- email
- profileImage
- vehicleType
- vehicleNumber
- licenceDocument
- accountStatus
- availabilityStatus
- createdAt
- updatedAt

delivery_orders

Fields:

- orderId
- restaurantId
- customerId
- riderId
- pickupAddress
- deliveryAddress
- pickupLocation
- deliveryLocation
- status
- paymentMode
- deliveryFee
- createdAt
- updatedAt

delivery_requests

Fields:

- requestId
- orderId
- riderId
- requestStatus
- expiresAt
- createdAt

rider_locations

Fields:

- riderId
- latitude
- longitude
- accuracy
- heading
- speed
- lastUpdatedAt

delivery_tracking

Fields:

- trackingId
- orderId
- riderId
- previousStatus
- currentStatus
- latitude
- longitude
- remarks
- timestamp

rider_earnings

Fields:

- earningId
- riderId
- orderId
- deliveryFee
- incentive
- totalAmount
- settlementStatus
- createdAt

delivery_issues

Fields:

- issueId
- orderId
- riderId
- issueType
- description
- imageUrl
- issueStatus
- createdAt

notifications

Fields:

- notificationId
- riderId
- title
- message
- type
- isRead
- createdAt

rider_shifts

Fields:

- shiftId
- riderId
- startTime
- endTime
- shiftStatus

cash_reconciliation

Fields:

- reconciliationId
- riderId
- collectedAmount
- submittedAmount
- difference
- verificationStatus
- createdAt

Use proper Firestore indexes, timestamps, references and data validation.

Avoid storing unnecessary duplicate information.

---

15. SECURITY REQUIREMENTS

Implement:

- Firebase Authentication.
- Firestore Security Rules.
- Firebase App Check.
- Role-based access control.
- Rider-specific data access.
- Secure document uploads.
- Backend OTP verification.
- Transaction-based order assignment.
- Backend status validation.
- Audit logs.
- Secure payment records.

Never expose sensitive customer or rider information to unauthorized users.

Do not store delivery OTPs in publicly readable documents.

Use trusted backend logic for critical operations.

---

16. EXISTING ERP INTEGRATION

Integrate Rider App with the existing Waiter, Chef and Manager applications.

Complete Order Workflow

1. Waiter creates an order.
2. Order reaches Chef.
3. Chef prepares food.
4. Chef marks order Ready.
5. Manager assigns Rider.
6. Rider receives delivery notification.
7. Rider accepts delivery.
8. Rider reaches restaurant.
9. Rider verifies and picks up order.
10. Rider navigates to customer.
11. Rider verifies customer OTP.
12. Rider completes delivery.
13. Manager receives delivery completion notification.
14. ERP updates final order status.

Maintain a single authoritative backend order lifecycle.

Do not create separate conflicting order statuses in different applications.

---

17. FLUTTER PROJECT STRUCTURE

Use clean architecture and feature-based organization.

Suggested folder structure:

lib/
core/
theme/
constants/
services/
utils/
exceptions/

features/
authentication/
registration/
dashboard/
profile/
delivery_requests/
pickup/
map_tracking/
delivery_confirmation/
earnings/
notifications/
support/
shift_management/

models/
repositories/
widgets/

main.dart

Separate:

- Presentation Layer.
- Business Logic Layer.
- Data Layer.

Use reusable widgets and maintainable state management.

---

18. TESTING REQUIREMENTS

Test all important workflows.

Authentication Testing

- OTP Login.
- Invalid OTP.
- Expired OTP.
- Unauthorized Access.

Delivery Testing

- Accept Delivery.
- Reject Delivery.
- Duplicate Assignment Prevention.
- Pickup Verification.
- Customer OTP.
- Delivery Completion.
- Failed Delivery.

Map Testing

- GPS Permissions.
- Location Updates.
- Map Loading.
- Route Calculation.
- Network Disconnection.
- GPS Accuracy.

Security Testing

- Unauthorized Order Access.
- Unauthorized Status Updates.
- OTP Security.
- Firestore Rules.

Performance Testing

- Battery Consumption.
- Firestore Read and Write Usage.
- Map Loading Performance.
- Network Usage.

---

19. EXPECTED DEVELOPMENT DELIVERABLES

Provide:

1. Complete UI/UX Design.
2. Screen-by-Screen Wireframes.
3. Flutter Source Code.
4. Design System.
5. Reusable Components.
6. Firebase Integration.
7. Firestore Database Schema.
8. Firestore Security Rules.
9. Firebase Cloud Functions.
10. Leaflet Map Integration.
11. OpenStreetMap Integration.
12. OSRM or GraphHopper Integration.
13. GPS Tracking.
14. Delivery Management.
15. Manager Dashboard Integration.
16. Testing Documentation.
17. Deployment Instructions.

---

20. FINAL DEVELOPMENT INSTRUCTIONS

Before writing code, analyze the existing Restaurant ERP project.

Understand the current database schema, order lifecycle, authentication system and role permissions.

Reuse existing functionality wherever possible.

Do not duplicate existing ERP modules.

Do not use Google Maps.

Use Flutter Map and OpenStreetMap-compatible tiles for map rendering.

Use a separate routing service for route calculation.

Prioritize:

- Simple Rider Experience.
- Fast Application Performance.
- Battery Efficiency.
- Secure Authentication.
- Reliable GPS Tracking.
- Accurate Delivery Status.
- Low Firebase Operational Cost.
- Scalable Architecture.

Develop the application module by module.

First create the complete screen structure and navigation flow.

Next implement the design system.

Then integrate Firebase.

Finally implement the map, delivery lifecycle, notifications and ERP synchronization.

Do not deliver only static UI screens.

The final application must be functional, tested, secure and production-ready.