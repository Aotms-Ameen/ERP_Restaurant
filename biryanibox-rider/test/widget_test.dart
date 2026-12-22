import 'dart:async';

import 'package:biryanibox_rider/app/app.dart';
import 'package:biryanibox_rider/core/exceptions/app_exception.dart';
import 'package:biryanibox_rider/core/services/proof_photo_picker.dart';
import 'package:biryanibox_rider/core/services/rider_launcher.dart';
import 'package:biryanibox_rider/core/services/token_store.dart';
import 'package:biryanibox_rider/core/theme/app_colors.dart';
import 'package:biryanibox_rider/core/theme/app_theme.dart';
import 'package:biryanibox_rider/core/widgets/app_button.dart';
import 'package:biryanibox_rider/core/widgets/app_text_field.dart';
import 'package:biryanibox_rider/features/auth/data/auth_repository.dart';
import 'package:biryanibox_rider/features/auth/domain/rider_user.dart';
import 'package:biryanibox_rider/features/dashboard/data/dashboard_repository.dart';
import 'package:biryanibox_rider/features/dashboard/domain/dashboard_summary.dart';
import 'package:biryanibox_rider/features/earnings/data/earnings_repository.dart';
import 'package:biryanibox_rider/features/earnings/domain/rider_earnings.dart';
import 'package:biryanibox_rider/features/notifications/application/notification_preferences.dart';
import 'package:biryanibox_rider/features/notifications/data/notifications_repository.dart';
import 'package:biryanibox_rider/features/notifications/data/push_service.dart';
import 'package:biryanibox_rider/features/notifications/domain/rider_notification.dart';
import 'package:biryanibox_rider/features/orders/data/orders_repository.dart';
import 'package:biryanibox_rider/features/orders/domain/rider_delivery.dart';
import 'package:biryanibox_rider/features/performance/data/performance_repository.dart';
import 'package:biryanibox_rider/features/performance/domain/rider_performance.dart';
import 'package:biryanibox_rider/features/shifts/data/shifts_repository.dart';
import 'package:biryanibox_rider/features/shifts/domain/rider_shift.dart';
import 'package:biryanibox_rider/features/support/data/support_repository.dart';
import 'package:biryanibox_rider/features/support/domain/support_models.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

const RiderUser _ravi = RiderUser(
  id: 'u1',
  name: 'Ravi Kumar',
  email: 'ravi@example.com',
  phone: '9876543210',
  status: 'approved',
);

DashboardSummary _summary({
  bool isOnline = true,
  int unread = 2,
  bool withActive = true,
  String activeStatus = 'picked_up',
}) {
  return DashboardSummary(
    rider: DashboardRider(
      id: 'u1',
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '9876543210',
      driverRating: 4.8,
      isOnline: isOnline,
      profileStatus: 'approved',
      totalDistanceKm: 128.5,
    ),
    activeDelivery: withActive
        ? ActiveDelivery(
            id: 'd1',
            status: activeStatus,
            orderNumber: 'BB-1042',
            customerName: 'Sneha Reddy',
            phone: '9988776655',
            deliveryAddress: 'Madhapur, Hyderabad',
            deliveryFee: 40,
            distanceKm: 4.2,
            estimatedMins: 18,
            orderTotal: 560,
            paymentMethod: 'cod',
            items: <String>['2 × Chicken Dum Biryani'],
          )
        : null,
    availableCount: 3,
    unreadNotifications: unread,
    today: const EarningBucket(deliveries: 4, earnings: 1240, distanceKm: 18.4),
    week: const EarningBucket(deliveries: 20, earnings: 5400, distanceKm: 90),
    month: const EarningBucket(deliveries: 80, earnings: 21000, distanceKm: 350),
    totals: const DashboardTotals(deliveries: 8, earnings: 2480, distanceKm: 42, skipped: 1),
  );
}

/// In-memory replacement for the encrypted keystore.
class _MemoryTokenStore extends TokenStore {
  _MemoryTokenStore([this._value]);

  String? _value;

  @override
  String? get token => _value;

  @override
  Future<String?> load() async => _value;

  @override
  Future<void> save(String token) async {
    _value = token;
  }

  @override
  Future<void> clear() async {
    _value = null;
  }
}

class _FakeAuthRepository extends AuthRepository {
  _FakeAuthRepository()
      : super(dio: Dio(), tokens: _MemoryTokenStore());

  RiderUser? meUser;
  AppException? meError;
  RiderUser? loginUser;
  AppException? loginError;
  AppException? registerError;
  Map<String, dynamic>? lastRegisterPayload;

  @override
  Future<RiderUser> fetchMe() async {
    if (meError != null) throw meError!;
    final RiderUser? user = meUser;
    if (user == null) throw const AppException('Invalid token', code: 'unauthorized');
    return user;
  }

  @override
  Future<RiderUser> login({required String email, required String password}) async {
    if (loginError != null) throw loginError!;
    return loginUser ?? _ravi;
  }

  @override
  Future<String> register(Map<String, dynamic> payload) async {
    lastRegisterPayload = payload;
    if (registerError != null) throw registerError!;
    return 'Registration submitted. Your account is awaiting owner approval.';
  }

  @override
  Future<String> uploadDocument({
    required String filePath,
    String filename = 'document.jpg',
    String kind = 'document',
  }) async {
    return 'https://example.com/rider-documents/$kind.jpg';
  }

  @override
  Future<void> forgotPassword(String email) async {}

  @override
  Future<void> logout() async {}
}

class _FakeDashboardRepository extends DashboardRepository {
  _FakeDashboardRepository() : super(dio: Dio());

  DashboardSummary? summary;
  AppException? fetchError;
  AppException? availabilityError;
  int fetchCount = 0;
  final List<bool> availabilityCalls = <bool>[];

  @override
  Future<DashboardSummary> fetchSummary() async {
    fetchCount++;
    if (fetchError != null) throw fetchError!;
    return summary ?? _summary();
  }

  @override
  Future<bool> setAvailability({required bool isOnline}) async {
    availabilityCalls.add(isOnline);
    if (availabilityError != null) throw availabilityError!;
    return isOnline;
  }
}

RiderDelivery _delivery({
  String id = 'd1',
  String status = 'pending',
  String orderNumber = 'BB-2048',
  String customerName = 'Sneha Reddy',
  String phone = '9988776655',
  String address = 'Madhapur, Hyderabad',
  String? deliveryNotes = 'Ring the bell twice',
  double pickupKm = 1.2,
  double deliveryKm = 4.2,
  int etaMins = 21,
  DeliveryPayment payment = const DeliveryPayment(
    method: 'cash',
    status: 'cod',
    isCod: true,
    isPrepaid: false,
    amount: 560,
  ),
  num deliveryFee = 40,
  int? secondsToExpiry = 180,
  String? skipReason,
  DateTime? skippedAt,
  DateTime? deliveredAt,
  bool waiterDispatched = false,
  DateTime? reachedRestaurantAt,
  DateTime? pickupOtpVerifiedAt,
  DateTime? pickedUpAt,
  DateTime? reachedCustomerAt,
  DateTime? deliveryOtpVerifiedAt,
  String? proofOfDeliveryUrl,
  String? failureReason,
  String? returnStatus,
}) {
  return RiderDelivery(
    id: id,
    status: status,
    orderNumber: orderNumber,
    customerName: customerName,
    phone: phone,
    deliveryAddress: address,
    deliveryNotes: deliveryNotes,
    deliveryFee: deliveryFee,
    deliveryDistanceKm: deliveryKm,
    pickupDistanceKm: pickupKm,
    etaMins: etaMins,
    payment: payment,
    orderTotal: payment.amount,
    secondsToExpiry: secondsToExpiry,
    deliveredAt: deliveredAt,
    skipReason: skipReason,
    skippedAt: skippedAt,
    waiterDispatched: waiterDispatched,
    reachedRestaurantAt: reachedRestaurantAt,
    pickupOtpVerifiedAt: pickupOtpVerifiedAt,
    pickedUpAt: pickedUpAt,
    reachedCustomerAt: reachedCustomerAt,
    deliveryOtpVerifiedAt: deliveryOtpVerifiedAt,
    proofOfDeliveryUrl: proofOfDeliveryUrl,
    failureReason: failureReason,
    returnStatus: returnStatus,
    items: const <String>['2 × Chicken Dum Biryani'],
    restaurant: const RestaurantInfo(
      name: 'Biryani Box',
      address: 'Trenset Mall, Benz Circle, Vijayawada',
    ),
  );
}

class _FakeOrdersRepository extends OrdersRepository {
  _FakeOrdersRepository() : super(dio: Dio());

  List<RiderDelivery> available = <RiderDelivery>[];
  RiderDelivery? active;
  List<RiderDelivery> completed = <RiderDelivery>[];
  List<RiderDelivery> skipped = <RiderDelivery>[];
  AppException? fetchError;
  AppException? acceptError;
  int availableFetches = 0;
  final List<String> accepted = <String>[];
  final List<({String id, String? reason})> skippedCalls = <({String id, String? reason})>[];

  @override
  Future<AvailableFeed> fetchAvailable({double? lat, double? lng}) async {
    availableFetches++;
    if (fetchError != null) throw fetchError!;
    return AvailableFeed(
      items: List<RiderDelivery>.of(available),
      serverTime: DateTime.now(),
    );
  }

  @override
  Future<RiderDelivery?> fetchActive() async {
    if (fetchError != null) throw fetchError!;
    final RiderDelivery? current = active;
    // Mirror the server: finished trips drop out of /my-active.
    if (current != null && (current.status == 'paid' || current.status == 'failed')) {
      return null;
    }
    return current;
  }

  @override
  Future<List<RiderDelivery>> fetchCompleted() async {
    if (fetchError != null) throw fetchError!;
    return List<RiderDelivery>.of(completed);
  }

  @override
  Future<List<RiderDelivery>> fetchSkipped() async {
    if (fetchError != null) throw fetchError!;
    return List<RiderDelivery>.of(skipped);
  }

  @override
  Future<RiderDelivery> accept(String id) async {
    if (acceptError != null) {
      // Mirror the server: a 409/400 means the request is no longer open.
      if (acceptError!.code == 'conflict' || acceptError!.code == 'validation') {
        available.removeWhere((RiderDelivery d) => d.id == id);
      }
      throw acceptError!;
    }
    accepted.add(id);
    final int index = available.indexWhere((RiderDelivery d) => d.id == id);
    if (index < 0) {
      throw const AppException(
        'This delivery has already been accepted by another rider.',
        code: 'conflict',
      );
    }
    final RiderDelivery target = available.removeAt(index);
    final RiderDelivery assigned = target.copyWith(status: 'assigned');
    active = assigned;
    return assigned;
  }

  @override
  Future<RiderDelivery> skip(String id, {String? reason}) async {
    skippedCalls.add((id: id, reason: reason));
    final int index = available.indexWhere((RiderDelivery d) => d.id == id);
    final RiderDelivery target = index >= 0 ? available.removeAt(index) : _delivery(id: id);
    final RiderDelivery entry = target.copyWith(skipReason: reason, skippedAt: DateTime.now());
    skipped = <RiderDelivery>[entry, ...skipped];
    return entry;
  }

  AppException? pickupError;
  final List<String> reachedCalls = <String>[];
  final List<({String id, String otp})> verifyOtpCalls = <({String id, String otp})>[];
  final List<String> confirmPickupCalls = <String>[];
  final List<({String id, String issueType, String? description})> issueCalls =
      <({String id, String issueType, String? description})>[];

  @override
  Future<RiderDelivery> reachedRestaurant(String id, {double? lat, double? lng}) async {
    if (pickupError != null) throw pickupError!;
    reachedCalls.add(id);
    final RiderDelivery current = active ?? _delivery(id: id, status: 'assigned');
    final RiderDelivery updated = current.copyWith(reachedRestaurantAt: DateTime.now());
    active = updated;
    return updated;
  }

  @override
  Future<RiderDelivery> verifyPickupOtp(String id, String otp) async {
    verifyOtpCalls.add((id: id, otp: otp));
    if (pickupError != null) throw pickupError!;
    final RiderDelivery current = active ?? _delivery(id: id, status: 'assigned');
    final RiderDelivery updated = current.copyWith(pickupOtpVerifiedAt: DateTime.now());
    active = updated;
    return updated;
  }

  @override
  Future<RiderDelivery> confirmPickup(String id, {String? otp}) async {
    if (pickupError != null) throw pickupError!;
    confirmPickupCalls.add(id);
    final RiderDelivery current = active ?? _delivery(id: id, status: 'assigned');
    final RiderDelivery updated = current.copyWith(
      status: 'picked_up',
      pickedUpAt: DateTime.now(),
      waiterDispatched: true,
    );
    active = updated;
    return updated;
  }

  @override
  Future<void> reportIssue(
    String id, {
    required String issueType,
    String? description,
    String? imageUrl,
  }) async {
    if (pickupError != null) throw pickupError!;
    issueCalls.add((id: id, issueType: issueType, description: description));
  }

  AppException? deliveryError;
  final List<String> reachedCustomerCalls = <String>[];
  final List<({String id, String otp})> verifyDeliveryOtpCalls = <({String id, String otp})>[];
  final List<String> resendDeliveryOtpCalls = <String>[];
  final List<({String id, String? otp, String? proofUrl})> confirmDeliveryCalls =
      <({String id, String? otp, String? proofUrl})>[];
  final List<String> markPaidCalls = <String>[];
  final List<({String id, String reason})> failDeliveryCalls = <({String id, String reason})>[];
  final List<({String id, String filePath, String filename})> uploadProofCalls =
      <({String id, String filePath, String filename})>[];
  final List<String> returnedCalls = <String>[];

  @override
  Future<RiderDelivery> reachedCustomer(String id, {double? lat, double? lng}) async {
    if (deliveryError != null) throw deliveryError!;
    reachedCustomerCalls.add(id);
    final RiderDelivery current = active ?? _delivery(id: id, status: 'picked_up');
    final RiderDelivery updated = current.copyWith(
      status: current.isPickedUp ? 'in_transit' : current.status,
      reachedCustomerAt: DateTime.now(),
    );
    active = updated;
    return updated;
  }

  @override
  Future<RiderDelivery> verifyDeliveryOtp(String id, String otp) async {
    verifyDeliveryOtpCalls.add((id: id, otp: otp));
    if (deliveryError != null) throw deliveryError!;
    final RiderDelivery current = active ?? _delivery(id: id, status: 'in_transit');
    final RiderDelivery updated = current.copyWith(deliveryOtpVerifiedAt: DateTime.now());
    active = updated;
    return updated;
  }

  @override
  Future<String> resendDeliveryOtp(String id) async {
    resendDeliveryOtpCalls.add(id);
    if (deliveryError != null) throw deliveryError!;
    return 'A new delivery OTP has been sent to the customer on WhatsApp.';
  }

  @override
  Future<RiderDelivery> confirmDelivery(String id, {String? otp, String? proofUrl}) async {
    confirmDeliveryCalls.add((id: id, otp: otp, proofUrl: proofUrl));
    if (deliveryError != null) throw deliveryError!;
    final RiderDelivery current = active ?? _delivery(id: id, status: 'in_transit');
    final DateTime now = DateTime.now();
    final RiderDelivery updated = current.copyWith(
      status: 'delivered',
      deliveredAt: now,
      reachedCustomerAt: current.reachedCustomerAt ?? now,
      deliveryOtpVerifiedAt: current.deliveryOtpVerifiedAt ?? now,
      proofOfDeliveryUrl: proofUrl,
    );
    active = updated;
    return updated;
  }

  @override
  Future<RiderDelivery> markPaid(String id) async {
    markPaidCalls.add(id);
    if (deliveryError != null) throw deliveryError!;
    final RiderDelivery current = active ?? _delivery(id: id, status: 'delivered');
    final RiderDelivery updated = current.copyWith(
      status: 'paid',
      deliveredAt: current.deliveredAt ?? DateTime.now(),
    );
    active = updated;
    return updated;
  }

  @override
  Future<RiderDelivery> failDelivery(String id, {required String reason}) async {
    failDeliveryCalls.add((id: id, reason: reason));
    if (deliveryError != null) throw deliveryError!;
    final RiderDelivery current = active ?? _delivery(id: id, status: 'in_transit');
    final bool pickedUp = current.isOutForDelivery || current.pickedUpAt != null;
    final RiderDelivery updated = current.copyWith(
      status: 'failed',
      failureReason: reason,
      returnStatus: pickedUp ? 'return_initiated' : null,
    );
    active = updated;
    return updated;
  }

  @override
  Future<String> uploadProofOfDelivery(
    String id, {
    required String filePath,
    String filename = 'proof.jpg',
  }) async {
    uploadProofCalls.add((id: id, filePath: filePath, filename: filename));
    if (deliveryError != null) throw deliveryError!;
    return 'https://example.com/delivery-proofs/$id/$filename';
  }

  @override
  Future<RiderDelivery> markReturned(String id, {String? remarks}) async {
    returnedCalls.add(id);
    if (deliveryError != null) throw deliveryError!;
    final RiderDelivery current = active ?? _delivery(id: id, status: 'failed');
    final RiderDelivery updated = current.copyWith(returnStatus: 'returned');
    active = updated;
    return updated;
  }
}

class _FakeNotificationsRepository extends NotificationsRepository {
  _FakeNotificationsRepository() : super(dio: Dio());

  List<RiderNotification> items = <RiderNotification>[];
  int unreadCount = 0;
  AppException? fetchError;
  int fetchCount = 0;
  final List<String> markedRead = <String>[];
  int markAllReadCalls = 0;
  final List<String> deleted = <String>[];
  final List<String> registeredTokens = <String>[];
  final List<String> unregisteredTokens = <String>[];

  @override
  Future<NotificationFeed> fetchAll() async {
    fetchCount++;
    if (fetchError != null) throw fetchError!;
    final List<RiderNotification> snapshot = List<RiderNotification>.of(items);
    return NotificationFeed(
      items: snapshot,
      unreadCount: NotificationFeed.unreadCountOf(unreadCount, snapshot),
    );
  }

  @override
  Future<void> markRead(String id) async {
    markedRead.add(id);
    items = <RiderNotification>[
      for (final RiderNotification n in items) n.id == id ? n.copyWith(isRead: true) : n,
    ];
    if (unreadCount > 0) unreadCount--;
  }

  @override
  Future<void> markAllRead() async {
    markAllReadCalls++;
    items = <RiderNotification>[
      for (final RiderNotification n in items) n.copyWith(isRead: true),
    ];
    unreadCount = 0;
  }

  @override
  Future<void> deleteOne(String id) async {
    deleted.add(id);
    items = items.where((RiderNotification n) => n.id != id).toList();
  }

  @override
  Future<void> registerDeviceToken({required String token, String platform = 'android'}) async {
    registeredTokens.add(token);
  }

  @override
  Future<void> unregisterDeviceToken(String token) async {
    unregisteredTokens.add(token);
  }
}

class _FakePushService implements PushService {
  final StreamController<PushMessage> foreground = StreamController<PushMessage>.broadcast();
  final StreamController<PushMessage> opened = StreamController<PushMessage>.broadcast();
  final StreamController<String> tokens = StreamController<String>.broadcast();

  final String _token = 'fcm-test-token';
  int initializeCalls = 0;

  @override
  String? get currentToken => _token;

  @override
  Stream<PushMessage> get foregroundMessages => foreground.stream;

  @override
  Stream<PushMessage> get openedMessages => opened.stream;

  @override
  Stream<String> get tokenRefreshes => tokens.stream;

  @override
  Future<String?> initialize() async {
    initializeCalls++;
    return _token;
  }

  @override
  Future<PushMessage?> getInitialMessage() async => null;

  @override
  Future<void> dispose() async {
    await foreground.close();
    await opened.close();
    await tokens.close();
  }
}

String _dayKey(int daysAgo) {
  final DateTime now = DateTime.now();
  final DateTime day = DateTime(now.year, now.month, now.day).subtract(Duration(days: daysAgo));
  final String month = day.month.toString().padLeft(2, '0');
  final String date = day.day.toString().padLeft(2, '0');
  return '${day.year}-$month-$date';
}

EarningsSummary _earningsSummary() {
  final DateTime now = DateTime.now();
  const List<num> dailyEarnings = <num>[120, 0, 210, 150, 80, 0, 210];
  return EarningsSummary(
    today: const EarningsPeriod(
      deliveries: 4,
      deliveryCharges: 160,
      incentives: 30,
      bonuses: 20,
      totalEarnings: 210,
      cashCollected: 500,
      onlinePayments: 300,
      distanceKm: 18.4,
    ),
    week: const EarningsPeriod(
      deliveries: 20,
      deliveryCharges: 800,
      incentives: 100,
      bonuses: 50,
      totalEarnings: 950,
      cashCollected: 2500,
      onlinePayments: 1800,
      distanceKm: 90,
    ),
    month: const EarningsPeriod(
      deliveries: 80,
      deliveryCharges: 3200,
      incentives: 400,
      bonuses: 200,
      totalEarnings: 3800,
      cashCollected: 9000,
      onlinePayments: 6000,
      distanceKm: 350,
    ),
    all: const EarningsPeriod(
      deliveries: 90,
      deliveryCharges: 3600,
      incentives: 400,
      bonuses: 200,
      totalEarnings: 4200,
      cashCollected: 9000,
      onlinePayments: 6000,
      distanceKm: 390,
    ),
    settlement: EarningsSettlement(
      cashCollected: 9000,
      submittedAmount: 7000,
      pendingAmount: 2000,
      lastSettlementAt: now.subtract(const Duration(days: 1)),
      history: <SettlementEntry>[
        SettlementEntry(
          id: 'st1',
          collectedAmount: 2500,
          submittedAmount: 2000,
          difference: 500,
          verificationStatus: 'verified',
          notes: 'Evening handover',
          reconciledAt: now.subtract(const Duration(days: 1)),
          createdAt: now.subtract(const Duration(days: 1)),
        ),
      ],
    ),
    daily: <EarningsDay>[
      for (int i = 6; i >= 0; i--)
        EarningsDay(
          date: _dayKey(i),
          deliveries: i == 0 ? 4 : 2,
          earnings: dailyEarnings[6 - i],
          deliveryCharges: 40,
          cashCollected: 100,
          onlinePayments: 100,
        ),
    ],
    paymentHistory: <PaymentHistoryItem>[
      PaymentHistoryItem(
        deliveryId: 'ph1',
        orderNumber: 'BB-5001',
        completedAt: now.subtract(const Duration(hours: 1)),
        paymentMethod: 'cash',
        paymentStatus: 'cod',
        isCash: true,
        orderTotal: 500,
        deliveryFee: 40,
        incentive: 10,
        bonus: 10,
        totalEarning: 60,
        settlementStatus: 'settled',
      ),
      PaymentHistoryItem(
        deliveryId: 'ph2',
        orderNumber: 'BB-5002',
        completedAt: now.subtract(const Duration(hours: 3)),
        paymentMethod: 'online',
        paymentStatus: 'paid',
        isCash: false,
        orderTotal: 300,
        deliveryFee: 40,
        totalEarning: 40,
        settlementStatus: 'online',
      ),
    ],
  );
}

class _FakeEarningsRepository extends EarningsRepository {
  _FakeEarningsRepository() : super(dio: Dio());

  EarningsSummary? summary;
  ReconciliationSummary? reconciliation;
  AppException? fetchError;
  AppException? reconciliationError;
  AppException? handoverError;
  int fetchCount = 0;
  int reconciliationFetchCount = 0;
  final List<({num submittedAmount, String? notes})> handoverCalls =
      <({num submittedAmount, String? notes})>[];

  @override
  Future<EarningsSummary> fetchEarnings() async {
    fetchCount++;
    if (fetchError != null) throw fetchError!;
    return summary ?? _earningsSummary();
  }

  @override
  Future<ReconciliationSummary> fetchReconciliation() async {
    reconciliationFetchCount++;
    if (reconciliationError != null) throw reconciliationError!;
    return reconciliation ?? _reconciliationSummary();
  }

  @override
  Future<SettlementEntry> submitHandover({required num submittedAmount, String? notes}) async {
    handoverCalls.add((submittedAmount: submittedAmount, notes: notes));
    if (handoverError != null) throw handoverError!;
    return SettlementEntry(
      id: 'st2',
      collectedAmount: 2000,
      submittedAmount: submittedAmount,
      difference: submittedAmount - 2000,
      verificationStatus: 'pending',
      notes: notes,
      createdAt: DateTime.now(),
    );
  }
}

ReconciliationSummary _reconciliationSummary() {
  final DateTime now = DateTime.now();
  return ReconciliationSummary(
    cashCollected: 9000,
    submittedAmount: 7000,
    pendingAmount: 2000,
    unsettledAmount: 2000,
    unsettledCount: 1,
    pendingHandovers: 0,
    lastHandoverAt: now.subtract(const Duration(days: 1)),
  );
}

RiderShift _completedShiftFixture() {
  return RiderShift(
    id: 'sh1',
    date: '2026-12-20',
    role: 'delivery',
    status: 'completed',
    checkIn: DateTime(2026, 12, 20, 9),
    checkOut: DateTime(2026, 12, 20, 17),
    durationMinutes: 480,
    breakMinutes: 30,
    workingMinutes: 450,
  );
}

class _FakeShiftsRepository extends ShiftsRepository {
  _FakeShiftsRepository() : super(dio: Dio());

  AppException? fetchError;
  AppException? actionError;
  int fetchCount = 0;
  final List<String> actions = <String>[];
  bool _checkedIn = false;
  bool _onBreak = false;
  int _breakMinutes = 10;
  int _durationMinutes = 100;
  final List<RiderShift> _history = <RiderShift>[_completedShiftFixture()];

  RiderShift? get _active {
    if (!_checkedIn) return null;
    return RiderShift(
      id: 's-active',
      date: '2026-12-21',
      role: 'delivery',
      status: 'active',
      onBreak: _onBreak,
      checkIn: DateTime.now().subtract(Duration(minutes: _durationMinutes)),
      durationMinutes: _durationMinutes,
      breakMinutes: _breakMinutes,
      workingMinutes: 90,
    );
  }

  ShiftSummary _current() {
    return ShiftSummary(
      isCheckedIn: _checkedIn,
      active: _active,
      today: const ShiftTotals(shifts: 1, workingMinutes: 90, breakMinutes: 10, totalMinutes: 100),
      week: const ShiftTotals(shifts: 5, workingMinutes: 480, breakMinutes: 45, totalMinutes: 525),
      month: const ShiftTotals(shifts: 20, workingMinutes: 1900, breakMinutes: 120, totalMinutes: 2020),
      all: const ShiftTotals(shifts: 40, workingMinutes: 3800, breakMinutes: 260, totalMinutes: 4060),
      history: List<RiderShift>.unmodifiable(_history),
    );
  }

  @override
  Future<ShiftSummary> fetchSummary() async {
    fetchCount++;
    if (fetchError != null) throw fetchError!;
    return _current();
  }

  @override
  Future<void> startShift() async {
    actions.add('start');
    if (actionError != null) throw actionError!;
    _checkedIn = true;
    _onBreak = false;
  }

  @override
  Future<void> startBreak() async {
    actions.add('break-start');
    if (actionError != null) throw actionError!;
    if (!_checkedIn) throw const AppException('Not checked in.', code: 'bad_request');
    _onBreak = true;
    _breakMinutes = 12;
    _durationMinutes = 102;
  }

  @override
  Future<void> endBreak() async {
    actions.add('break-end');
    if (actionError != null) throw actionError!;
    if (!_checkedIn) throw const AppException('Not checked in.', code: 'bad_request');
    _onBreak = false;
  }

  @override
  Future<void> endShift() async {
    actions.add('end');
    if (actionError != null) throw actionError!;
    _checkedIn = false;
    _onBreak = false;
    final DateTime now = DateTime.now();
    _history.insert(
      0,
      RiderShift(
        id: 's2',
        date: '2026-12-21',
        role: 'delivery',
        status: 'completed',
        checkIn: now.subtract(const Duration(minutes: 102)),
        checkOut: now,
        durationMinutes: 102,
        breakMinutes: 12,
        workingMinutes: 90,
      ),
    );
  }
}

RiderPerformance _performanceFixture() {
  return RiderPerformance(
    today: const PerformanceBucket(completed: 3, failed: 0, averageDeliveryTimeMins: 20),
    week: const PerformanceBucket(completed: 12, failed: 1, averageDeliveryTimeMins: 22),
    month: const PerformanceBucket(completed: 40, failed: 2, averageDeliveryTimeMins: 24),
    all: const PerformanceBucket(completed: 90, failed: 4, averageDeliveryTimeMins: 25),
    acceptedRequests: 8,
    rejectedRequests: 1,
    acceptanceRate: 88.9,
    completedDeliveries: 90,
    failedDeliveries: 4,
    averageDeliveryTimeMins: 25,
    customerRating: 4.7,
    attendance: const PerformanceAttendance(
      shiftsLast30Days: 2,
      daysWorkedLast30Days: 1,
      workingMinutesLast30Days: 95,
      breakMinutesLast30Days: 15,
      attendanceRate: 3.3,
    ),
    generatedAt: DateTime.now(),
  );
}

class _FakePerformanceRepository extends PerformanceRepository {
  _FakePerformanceRepository() : super(dio: Dio());

  RiderPerformance? performance;
  AppException? fetchError;
  int fetchCount = 0;

  @override
  Future<RiderPerformance> fetchPerformance() async {
    fetchCount++;
    if (fetchError != null) throw fetchError!;
    return performance ?? _performanceFixture();
  }
}

SupportOverview _supportOverview() {
  final DateTime now = DateTime.now();
  return SupportOverview(
    manager: const ManagerContact(
      id: 'm1',
      name: 'Priya Sharma',
      role: 'manager',
      phone: '9876500000',
    ),
    restaurantPhone: '9876500000',
    faq: defaultSupportFaq,
    tickets: <SupportTicket>[
      SupportTicket(
        id: 't0',
        category: 'payment',
        subject: 'Payout missing',
        description: 'Last week payout was not credited.',
        status: 'resolved',
        reply: 'Credited today.',
        repliedAt: now.subtract(const Duration(days: 1)),
        createdAt: now.subtract(const Duration(days: 2)),
      ),
    ],
    openTickets: 0,
  );
}

class _FakeSupportRepository extends SupportRepository {
  _FakeSupportRepository() : super(dio: Dio());

  SupportOverview? overview;
  AppException? fetchError;
  AppException? ticketError;
  AppException? sosError;
  int fetchCount = 0;
  int _nextTicket = 1;
  final List<({String category, String subject, String description, String? deliveryId})> ticketCalls =
      <({String category, String subject, String description, String? deliveryId})>[];
  final List<({double? lat, double? lng, String? address, String? message, String? deliveryId})> sosCalls =
      <({double? lat, double? lng, String? address, String? message, String? deliveryId})>[];

  @override
  Future<SupportOverview> fetchOverview() async {
    fetchCount++;
    if (fetchError != null) throw fetchError!;
    return overview ?? _supportOverview();
  }

  @override
  Future<SupportTicket> createTicket({
    required String category,
    required String subject,
    required String description,
    String? deliveryId,
  }) async {
    ticketCalls.add((
      category: category,
      subject: subject,
      description: description,
      deliveryId: deliveryId,
    ));
    if (ticketError != null) throw ticketError!;
    return SupportTicket(
      id: 't${_nextTicket++}',
      category: category,
      subject: subject,
      description: description,
      status: 'open',
      createdAt: DateTime.now(),
    );
  }

  @override
  Future<SosResult> triggerSos({
    double? lat,
    double? lng,
    String? address,
    String? message,
    String? deliveryId,
  }) async {
    sosCalls.add((
      lat: lat,
      lng: lng,
      address: address,
      message: message,
      deliveryId: deliveryId,
    ));
    if (sosError != null) throw sosError!;
    return SosResult(
      alert: SosAlert(
        id: 's1',
        status: 'open',
        address: address,
        lat: lat,
        lng: lng,
        message: message,
        createdAt: DateTime.now(),
      ),
      message: 'SOS alert sent. Managers and the counter have been notified with your location.',
    );
  }
}

class _FakeRiderLauncher implements RiderLauncher {
  final List<String> directions = <String>[];
  final List<String> calls = <String>[];
  bool result = true;

  @override
  Future<bool> openDirections({required String address, double? lat, double? lng}) async {
    directions.add(address);
    return result;
  }

  @override
  Future<bool> call(String phone) async {
    calls.add(phone);
    return result;
  }
}

class _FakeProofPhotoPicker implements ProofPhotoPicker {
  PickedProofPhoto? photo = const PickedProofPhoto(path: '/tmp/proof.jpg', filename: 'proof.jpg');
  int calls = 0;

  @override
  Future<PickedProofPhoto?> pickPhoto() async {
    calls++;
    return photo;
  }
}

Widget _buildApp({
  required _MemoryTokenStore tokens,
  required _FakeAuthRepository repo,
  _FakeDashboardRepository? dashboard,
  _FakeNotificationsRepository? notifications,
  _FakeOrdersRepository? orders,
  _FakePushService? push,
  _FakeEarningsRepository? earnings,
  _FakeSupportRepository? support,
  _FakeShiftsRepository? shifts,
  _FakePerformanceRepository? performance,
  _FakeRiderLauncher? launcher,
  _FakeProofPhotoPicker? proofPicker,
}) {
  return ProviderScope(
    overrides: [
      tokenStoreProvider.overrideWithValue(tokens),
      authRepositoryProvider.overrideWithValue(repo),
      dashboardRepositoryProvider.overrideWithValue(dashboard ?? _FakeDashboardRepository()),
      notificationsRepositoryProvider
          .overrideWithValue(notifications ?? _FakeNotificationsRepository()),
      ordersRepositoryProvider.overrideWithValue(orders ?? _FakeOrdersRepository()),
      earningsRepositoryProvider.overrideWithValue(earnings ?? _FakeEarningsRepository()),
      supportRepositoryProvider.overrideWithValue(support ?? _FakeSupportRepository()),
      shiftsRepositoryProvider.overrideWithValue(shifts ?? _FakeShiftsRepository()),
      performanceRepositoryProvider.overrideWithValue(performance ?? _FakePerformanceRepository()),
      pushServiceProvider.overrideWithValue(push ?? _FakePushService()),
      riderLauncherProvider.overrideWithValue(launcher ?? _FakeRiderLauncher()),
      proofPhotoPickerProvider.overrideWithValue(proofPicker ?? _FakeProofPhotoPicker()),
    ],
    child: const BiryaniBoxRiderApp(),
  );
}

Future<void> _finishSplash(WidgetTester tester) async {
  await tester.pump(const Duration(milliseconds: 1400));
  await tester.pumpAndSettle();
}

Future<void> _enterByLabel(WidgetTester tester, String label, String value) async {
  final Finder field = find.ancestor(
    of: find.text(label),
    matching: find.byType(AppTextField),
  );
  await tester.ensureVisible(field);
  await tester.pumpAndSettle();
  await tester.enterText(find.descendant(of: field, matching: find.byType(TextFormField)), value);
  await tester.pump();
}

Future<void> _openOrdersTab(WidgetTester tester) async {
  await tester.tap(find.text('Orders'));
  await tester.pumpAndSettle();
}

Future<void> _openEarningsTab(WidgetTester tester) async {
  await tester.tap(find.text('Earnings'));
  await tester.pumpAndSettle();
}

Future<void> _openSupport(WidgetTester tester) async {
  await tester.tap(find.text('Profile'));
  await tester.pumpAndSettle();
  final Finder tile = find.text('Help & support');
  await tester.ensureVisible(tile);
  await tester.pumpAndSettle();
  await tester.tap(tile);
  await tester.pumpAndSettle();
}

Future<void> _openShifts(WidgetTester tester) async {
  await tester.tap(find.text('Profile'));
  await tester.pumpAndSettle();
  final Finder tile = find.byKey(const ValueKey('profile-shifts-tile'));
  await tester.ensureVisible(tile);
  await tester.pumpAndSettle();
  await tester.tap(tile);
  await tester.pumpAndSettle();
}

Future<void> _openPickup(WidgetTester tester, {String id = 'p1'}) async {
  await _openOrdersTab(tester);
  await tester.tap(find.byKey(const ValueKey('orders-tab-active')));
  await tester.pumpAndSettle();
  final Finder open = find.byKey(ValueKey<String>('open-pickup-$id'));
  await tester.ensureVisible(open);
  await tester.pumpAndSettle();
  await tester.tap(open);
  await tester.pumpAndSettle();
}

Future<void> _openDelivery(WidgetTester tester, {String id = 'dv1'}) async {
  await _openOrdersTab(tester);
  await tester.tap(find.byKey(const ValueKey('orders-tab-active')));
  await tester.pumpAndSettle();
  final Finder open = find.byKey(ValueKey<String>('open-delivery-$id'));
  await tester.ensureVisible(open);
  await tester.pumpAndSettle();
  await tester.tap(open);
  await tester.pumpAndSettle();
}

/// Scrolls the visible list until [target] is built and on screen.
///
/// A positive [delta] scrolls down the list; a negative one scrolls back up.
Future<void> _scrollTo(WidgetTester tester, Finder target, {double delta = 200}) async {
  await tester.scrollUntilVisible(
    target,
    delta,
    scrollable: find.byType(Scrollable).first,
    maxScrolls: 60,
  );
  await tester.pumpAndSettle();
}

Future<void> _tapButton(WidgetTester tester, String label) async {
  final Finder button = find.text(label);
  await tester.ensureVisible(button);
  await tester.pumpAndSettle();
  await tester.tap(button);
  await tester.pumpAndSettle();
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues(<String, Object>{});
  });

  test('design tokens match the master prompt palette', () {
    expect(AppColors.orange, const Color(0xFFFF7900));
    expect(AppColors.black, const Color(0xFF171717));
    expect(AppColors.success, const Color(0xFF16A34A));
    expect(AppColors.error, const Color(0xFFDC2626));

    final ThemeData theme = AppTheme.light;
    expect(theme.colorScheme.primary, AppColors.orange);
    expect(theme.useMaterial3, isTrue);
    expect(theme.scaffoldBackgroundColor, AppColors.white);
  });

  testWidgets('splash shows the login screen when no session is stored',
      (WidgetTester tester) async {
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore(), repo: _FakeAuthRepository()));

    expect(find.text('BiryaniBox Rider'), findsOneWidget);
    expect(find.text('Checking your session…'), findsOneWidget);

    await _finishSplash(tester);

    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.text('Create rider account'), findsOneWidget);
  });

  testWidgets('splash routes an approved rider straight to the dashboard',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore('jwt-token'), repo: repo));

    await _finishSplash(tester);

    expect(find.text('Today at a glance'), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
  });

  testWidgets('login surfaces the pending-approval message', (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()
      ..loginError = const AppException(
        'Your account is awaiting owner approval.',
        code: 'pending_approval',
      );
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore(), repo: repo));
    await _finishSplash(tester);

    await tester.enterText(find.byType(TextFormField).at(0), 'ravi@example.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'secret123');
    await _tapButton(tester, 'Sign in');

    expect(find.text('Your account is awaiting owner approval.'), findsOneWidget);
    expect(find.text('Today at a glance'), findsNothing);
  });

  testWidgets('successful login opens the dashboard and profile shows the rider',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..loginUser = _ravi;
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore(), repo: repo));
    await _finishSplash(tester);

    await tester.enterText(find.byType(TextFormField).at(0), 'ravi@example.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'secret123');
    await _tapButton(tester, 'Sign in');

    expect(find.text('Today at a glance'), findsOneWidget);

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    expect(find.text('Ravi Kumar'), findsOneWidget);
    expect(find.textContaining('+91 98765 43210'), findsOneWidget);
    expect(find.text('My shifts'), findsOneWidget);
    expect(find.text('Performance'), findsOneWidget);
    expect(find.text('Sign out'), findsOneWidget);
  });

  testWidgets('registration walks through personal, vehicle and bank steps',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository();
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore(), repo: repo));
    await _finishSplash(tester);

    await _tapButton(tester, 'Create rider account');
    expect(find.text('Personal details'), findsOneWidget);

    // Required fields block the step until filled in.
    await _tapButton(tester, 'Continue');
    expect(find.text('Full name is required'), findsOneWidget);

    await _enterByLabel(tester, 'Full name *', 'Ravi Kumar');
    await _enterByLabel(tester, 'Mobile number *', '9876543210');
    await _enterByLabel(tester, 'Email address *', 'ravi@example.com');
    await _enterByLabel(tester, 'Password *', 'secret123');
    await _tapButton(tester, 'Continue');

    expect(find.text('Vehicle & documents'), findsOneWidget);

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Bike').last);
    await tester.pumpAndSettle();
    await _enterByLabel(tester, 'Vehicle registration number *', 'ts09ab1234');
    await _enterByLabel(tester, 'Driving licence number *', 'ts0520210012345');
    await _tapButton(tester, 'Continue');

    expect(find.text('Bank details'), findsOneWidget);
    await _enterByLabel(tester, 'IFSC code (optional)', 'HDFC0001234');
    await _tapButton(tester, 'Submit application');

    expect(find.text('Your account is awaiting owner approval'), findsOneWidget);
    expect(find.textContaining('ravi@example.com'), findsOneWidget);

    final Map<String, dynamic> payload = repo.lastRegisterPayload!;
    expect(payload['name'], 'Ravi Kumar');
    expect(payload['phone'], '9876543210');
    expect(payload['email'], 'ravi@example.com');
    expect(payload['vehicle_type'], 'Bike');
    expect(payload['vehicle_registration_number'], 'TS09AB1234');
    expect(payload['licence_number'], 'TS0520210012345');
    expect(payload['ifsc_code'], 'HDFC0001234');
    expect(payload.containsKey('dob'), isFalse);
    expect(payload.containsKey('bank_account'), isFalse);
  });

  testWidgets('legal links open the terms and privacy sheets', (WidgetTester tester) async {
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore(), repo: _FakeAuthRepository()));
    await _finishSplash(tester);

    await tester.scrollUntilVisible(
      find.text('Terms & Conditions'),
      150,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Terms & Conditions'));
    await tester.pumpAndSettle();
    expect(find.text('Using the rider app'), findsOneWidget);

    await tester.tapAt(const Offset(10, 10));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Privacy Policy'));
    await tester.tap(find.text('Privacy Policy'));
    await tester.pumpAndSettle();
    expect(find.text('What we collect'), findsOneWidget);
  });

  testWidgets('bottom navigation switches tabs', (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore('jwt-token'), repo: repo));
    await _finishSplash(tester);

    await tester.tap(find.text('Orders'));
    await tester.pumpAndSettle();
    expect(find.text('No available requests'), findsOneWidget);

    await _openEarningsTab(tester);
    expect(find.byKey(const ValueKey('earnings-screen')), findsOneWidget);
    expect(find.byKey(const ValueKey('earnings-chart')), findsOneWidget);

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    expect(find.text('Design system preview'), findsOneWidget);
  });

  testWidgets('dashboard renders live summary data and the unread bell badge',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore('jwt-token'), repo: repo));
    await _finishSplash(tester);

    expect(find.text('Ravi Kumar'), findsOneWidget);
    expect(find.text('You are online'), findsOneWidget);
    expect(find.text('₹1,240'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
    expect(find.text('42 km'), findsOneWidget);

    final Finder badge = find.byKey(const ValueKey('notifications-badge'));
    expect(badge, findsOneWidget);
    expect(find.descendant(of: badge, matching: find.text('2')), findsOneWidget);

    // The delivery card and performance card sit below the fold on the test
    // viewport, so scroll each value into view before asserting it.
    for (final String text in <String>[
      '#BB-1042',
      'Picked up',
      'Customer · Sneha Reddy',
      'Drop · Madhapur, Hyderabad',
      'Cash on delivery',
      '₹560',
      'Acceptance',
      '89%',
      '4.8',
    ]) {
      await tester.scrollUntilVisible(
        find.text(text),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expect(find.text(text), findsOneWidget);
    }
  });

  testWidgets('online switch persists availability and rolls back on failure',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeDashboardRepository dashboard = _FakeDashboardRepository();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      dashboard: dashboard,
    ));
    await _finishSplash(tester);

    await tester.tap(find.byKey(const ValueKey('online-switch')));
    await tester.pumpAndSettle();
    expect(dashboard.availabilityCalls, <bool>[false]);
    expect(find.text('You are offline'), findsOneWidget);

    dashboard.availabilityError = const AppException('Could not reach the server.', code: 'network');
    await tester.tap(find.byKey(const ValueKey('online-switch')));
    await tester.pumpAndSettle();
    expect(dashboard.availabilityCalls, <bool>[false, true]);
    expect(find.text('Could not reach the server.'), findsOneWidget);
    expect(find.text('You are offline'), findsOneWidget);
  });

  testWidgets('device token registers on sign-in and unregisters on sign-out',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeNotificationsRepository notifications = _FakeNotificationsRepository();
    final _FakePushService push = _FakePushService();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      notifications: notifications,
      push: push,
    ));
    await _finishSplash(tester);

    expect(push.initializeCalls, 1);
    expect(notifications.registeredTokens, contains('fcm-test-token'));

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Sign out'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(TextButton, 'Sign out').last);
    await tester.pumpAndSettle();

    expect(find.text('Welcome back'), findsOneWidget);
    expect(notifications.unregisteredTokens, contains('fcm-test-token'));
  });

  testWidgets('notification history lists items and mark-all-read clears the badge',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeNotificationsRepository notifications = _FakeNotificationsRepository()
      ..unreadCount = 2
      ..items = <RiderNotification>[
        RiderNotification(
          id: 'n1',
          type: 'delivery',
          title: 'New Delivery Order',
          message: 'Order #BB-1042 is ready for pickup.',
          createdAt: DateTime.now().subtract(const Duration(minutes: 5)),
        ),
        RiderNotification(
          id: 'n2',
          type: 'announcement',
          title: 'Kitchen update',
          message: 'Closing early tonight.',
          createdAt: DateTime.now().subtract(const Duration(hours: 2)),
        ),
      ];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      notifications: notifications,
    ));
    await _finishSplash(tester);

    expect(find.byKey(const ValueKey('notifications-badge')), findsOneWidget);

    await tester.tap(find.byTooltip('Notifications'));
    await tester.pumpAndSettle();

    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('New Delivery Order'), findsOneWidget);
    expect(find.text('Kitchen update'), findsOneWidget);
    expect(find.text('5 min ago'), findsOneWidget);

    await tester.tap(find.text('Mark all read'));
    await tester.pumpAndSettle();
    expect(notifications.markAllReadCalls, 1);
    expect(find.text('Mark all read'), findsNothing);

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('notifications-badge')), findsNothing);
  });

  testWidgets('tapping a delivery notification marks it read and opens Orders',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeNotificationsRepository notifications = _FakeNotificationsRepository()
      ..unreadCount = 2
      ..items = <RiderNotification>[
        RiderNotification(
          id: 'n1',
          type: 'delivery',
          title: 'New Delivery Order',
          message: 'Order #BB-1042 is ready for pickup.',
          createdAt: DateTime.now().subtract(const Duration(minutes: 5)),
        ),
        RiderNotification(
          id: 'n2',
          type: 'announcement',
          title: 'Kitchen update',
          message: 'Closing early tonight.',
          createdAt: DateTime.now().subtract(const Duration(hours: 2)),
        ),
      ];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      notifications: notifications,
    ));
    await _finishSplash(tester);

    await tester.tap(find.byTooltip('Notifications'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('New Delivery Order'));
    await tester.pumpAndSettle();

    expect(notifications.markedRead, contains('n1'));
    expect(find.text('No available requests'), findsOneWidget);
  });

  testWidgets('alert preferences sheet toggles vibration and persists it',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    await tester.pumpWidget(_buildApp(tokens: _MemoryTokenStore('jwt-token'), repo: repo));
    await _finishSplash(tester);

    await tester.tap(find.byTooltip('Notifications'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Alert preferences'));
    await tester.pumpAndSettle();

    expect(find.text('Alert preferences'), findsOneWidget);
    expect(find.text('Alert sound'), findsOneWidget);
    expect(find.text('Vibration'), findsOneWidget);

    await tester.tap(find.widgetWithText(SwitchListTile, 'Vibration'));
    await tester.pumpAndSettle();

    final SwitchListTile vibrationTile = tester.widget<SwitchListTile>(
      find.widgetWithText(SwitchListTile, 'Vibration'),
    );
    expect(vibrationTile.value, isFalse);

    final SharedPreferences prefs = await SharedPreferences.getInstance();
    expect(prefs.getBool(NotificationPreferencesController.vibrationKey), isFalse);
  });

  testWidgets('foreground push shows an in-app alert and refreshes data',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeDashboardRepository dashboard = _FakeDashboardRepository();
    final _FakeNotificationsRepository notifications = _FakeNotificationsRepository();
    final _FakePushService push = _FakePushService();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      dashboard: dashboard,
      notifications: notifications,
      push: push,
    ));
    await _finishSplash(tester);

    final int dashboardFetchesBefore = dashboard.fetchCount;
    expect(dashboardFetchesBefore, 1);

    push.foreground.add(const PushMessage(
      title: 'Order Cooked',
      body: 'Order #BB-1042 is ready at the counter.',
      type: 'delivery',
      event: 'counter_ready',
    ));
    await tester.pump();
    await tester.pumpAndSettle();

    expect(find.textContaining('Order Cooked'), findsOneWidget);
    expect(dashboard.fetchCount, greaterThan(dashboardFetchesBefore));
    expect(notifications.fetchCount, greaterThan(0));

    await tester.tap(find.text('View'));
    await tester.pumpAndSettle();
    expect(find.text('No available requests'), findsOneWidget);
  });

  testWidgets('tapping a push while the app is closed deep-links to Orders',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakePushService push = _FakePushService();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      push: push,
    ));
    await _finishSplash(tester);

    push.opened.add(const PushMessage(
      title: 'Order Dispatched',
      body: 'Accept the pickup now.',
      type: 'delivery',
      event: 'dispatch',
    ));
    await tester.pump();
    await tester.pumpAndSettle();

    expect(find.text('No available requests'), findsOneWidget);
  });

  testWidgets('available request card shows order, route, payment and countdown',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..available = <RiderDelivery>[_delivery()];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openOrdersTab(tester);

    expect(find.byKey(const ValueKey('request-d1')), findsOneWidget);
    expect(find.text('#BB-2048'), findsOneWidget);
    expect(find.text('Biryani Box'), findsOneWidget);
    expect(find.text('Trenset Mall, Benz Circle, Vijayawada'), findsOneWidget);
    expect(find.text('Customer · Sneha Reddy'), findsOneWidget);
    expect(find.text('Madhapur, Hyderabad'), findsOneWidget);
    expect(find.text('1.2 km'), findsOneWidget);
    expect(find.text('4.2 km'), findsOneWidget);
    expect(find.text('21 min'), findsOneWidget);
    expect(find.text('COD'), findsOneWidget);
    expect(find.text('₹560'), findsOneWidget);
    expect(find.text('Accept'), findsOneWidget);
    expect(find.text('Reject'), findsOneWidget);

    final Finder countdown = find.descendant(
      of: find.byKey(const ValueKey('request-countdown-d1')),
      matching: find.byType(Text),
    );
    expect(countdown, findsOneWidget);
    final String label = tester.widget<Text>(countdown).data!;
    expect(label, matches(RegExp(r'^\d{2}:\d{2}$')));
    final List<String> parts = label.split(':');
    final int seconds = int.parse(parts[0]) * 60 + int.parse(parts[1]);
    expect(seconds, inInclusiveRange(170, 180));
  });

  testWidgets('accepting a request moves it to the Active tab',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..available = <RiderDelivery>[_delivery()];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openOrdersTab(tester);

    final Finder accept = find.byKey(const ValueKey('accept-d1'));
    await tester.ensureVisible(accept);
    await tester.pumpAndSettle();
    await tester.tap(accept);
    await tester.pumpAndSettle();

    expect(orders.accepted, <String>['d1']);
    expect(
      find.text('Delivery accepted. Collect it from the counter once handed over.'),
      findsOneWidget,
    );
    expect(find.byKey(const ValueKey('active-d1')), findsOneWidget);
    expect(find.text('#BB-2048'), findsOneWidget);
    expect(find.text('Assigned'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('orders-tab-available')));
    await tester.pumpAndSettle();
    expect(find.text('No available requests'), findsOneWidget);
  });

  testWidgets('rejecting a request stores the reason on the Skipped tab',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..available = <RiderDelivery>[_delivery()];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openOrdersTab(tester);

    final Finder reject = find.byKey(const ValueKey('reject-d1'));
    await tester.ensureVisible(reject);
    await tester.pumpAndSettle();
    await tester.tap(reject);
    await tester.pumpAndSettle();

    expect(find.text('Reject request'), findsNWidgets(2));
    expect(
      find.text('Why are you skipping #BB-2048? Managers are notified.'),
      findsOneWidget,
    );

    await tester.tap(find.text('Too far from my route'));
    await tester.pumpAndSettle();
    final Finder confirm = find.byKey(const ValueKey('confirm-reject'));
    await tester.ensureVisible(confirm);
    await tester.pumpAndSettle();
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(orders.skippedCalls, hasLength(1));
    expect(orders.skippedCalls.single.id, 'd1');
    expect(orders.skippedCalls.single.reason, 'Too far from my route');
    expect(find.text('Order skipped. Managers notified.'), findsOneWidget);
    expect(find.text('No available requests'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('orders-tab-skipped')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('skipped-d1')), findsOneWidget);
    expect(find.text('#BB-2048'), findsOneWidget);
    expect(find.text('Reason: Too far from my route'), findsOneWidget);
  });

  testWidgets('a request disappears when its countdown reaches zero',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..available = <RiderDelivery>[
        _delivery(id: 'd-exp', orderNumber: 'BB-9001', secondsToExpiry: 3),
      ];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openOrdersTab(tester);

    expect(find.text('#BB-9001'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pump();

    expect(find.text('#BB-9001'), findsNothing);
    expect(find.text('No available requests'), findsOneWidget);
  });

  testWidgets('opening a delivery_request push auto-accepts that delivery once',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..available = <RiderDelivery>[_delivery(id: 'd7', orderNumber: 'BB-3001')];
    final _FakePushService push = _FakePushService();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
      push: push,
    ));
    await _finishSplash(tester);

    const PushMessage request = PushMessage(
      title: 'Delivery Order Accepted',
      body: 'Order #BB-3001 is ready for pickup.',
      type: 'delivery',
      event: 'delivery_request',
      deliveryId: 'd7',
    );
    push.opened.add(request);
    await tester.pump();
    await tester.pumpAndSettle();

    expect(orders.accepted, <String>['d7']);
    expect(find.byKey(const ValueKey('active-d7')), findsOneWidget);
    expect(find.text('#BB-3001'), findsOneWidget);

    // Replaying the same deep link must not claim it again.
    push.opened.add(request);
    await tester.pump();
    await tester.pumpAndSettle();
    expect(orders.accepted, <String>['d7']);
  });

  testWidgets('active, history and skipped tabs render their deliveries',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(
        id: 'a1',
        status: 'picked_up',
        orderNumber: 'BB-4001',
        address: 'Kukatpally, Hyderabad',
      )
      ..completed = <RiderDelivery>[
        _delivery(
          id: 'h1',
          status: 'delivered',
          orderNumber: 'BB-4002',
          address: 'Gachibowli, Hyderabad',
          deliveredAt: DateTime.now().subtract(const Duration(hours: 2)),
          secondsToExpiry: null,
        ),
      ]
      ..skipped = <RiderDelivery>[
        _delivery(
          id: 's1',
          status: 'pending',
          orderNumber: 'BB-4003',
          address: 'Ameerpet, Hyderabad',
          skipReason: 'Vehicle issue',
          skippedAt: DateTime.now().subtract(const Duration(minutes: 10)),
          secondsToExpiry: null,
        ),
      ];
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openOrdersTab(tester);

    await tester.tap(find.byKey(const ValueKey('orders-tab-active')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('active-a1')), findsOneWidget);
    expect(find.text('#BB-4001'), findsOneWidget);
    expect(find.text('Picked up'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('orders-tab-history')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('history-h1')), findsOneWidget);
    expect(find.text('#BB-4002'), findsOneWidget);
    expect(find.text('Delivered'), findsOneWidget);
    expect(find.text('+₹40'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('orders-tab-skipped')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('skipped-s1')), findsOneWidget);
    expect(find.text('#BB-4003'), findsOneWidget);
    expect(find.text('Reason: Vehicle issue'), findsOneWidget);
  });

  testWidgets('an already accepted request is removed with the server message',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..available = <RiderDelivery>[_delivery()]
      ..acceptError = const AppException(
        'This delivery has already been accepted by another rider.',
        code: 'conflict',
      );
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openOrdersTab(tester);

    final Finder accept = find.byKey(const ValueKey('accept-d1'));
    await tester.ensureVisible(accept);
    await tester.pumpAndSettle();
    await tester.tap(accept);
    await tester.pumpAndSettle();

    expect(orders.accepted, isEmpty);
    expect(
      find.text('This delivery has already been accepted by another rider.'),
      findsOneWidget,
    );
    expect(find.text('No available requests'), findsOneWidget);
  });

  testWidgets('pickup screen shows restaurant details and records arrival',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(id: 'p1', status: 'assigned', orderNumber: 'BB-7001');
    final _FakeRiderLauncher launcher = _FakeRiderLauncher();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
      launcher: launcher,
    ));
    await _finishSplash(tester);
    await _openPickup(tester);

    expect(find.byKey(const ValueKey('pickup-screen')), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('pickup-order-number'))).data,
      '#BB-7001',
    );
    expect(find.byKey(const ValueKey('pickup-restaurant-name')), findsOneWidget);
    expect(find.text('Biryani Box'), findsOneWidget);
    expect(find.text('Trenset Mall, Benz Circle, Vijayawada'), findsOneWidget);
    expect(find.text('Order ID'), findsOneWidget);
    expect(find.text('Restaurant contact'), findsOneWidget);
    expect(find.textContaining('Pickup instructions:'), findsOneWidget);
    expect(find.byKey(const ValueKey('pickup-navigate')), findsOneWidget);
    expect(find.byKey(const ValueKey('pickup-call')), findsOneWidget);

    final Finder navigate = find.byKey(const ValueKey('pickup-navigate'));
    await _scrollTo(tester, navigate);
    await tester.tap(navigate);
    await tester.pumpAndSettle();
    expect(launcher.directions, <String>['Trenset Mall, Benz Circle, Vijayawada']);

    final Finder reached = find.byKey(const ValueKey('pickup-reached'));
    await _scrollTo(tester, reached);
    await tester.tap(reached);
    await tester.pumpAndSettle();

    expect(orders.reachedCalls, <String>['p1']);
    expect(
      find.text('Restaurant arrival recorded. Ask counter staff for the pickup OTP.'),
      findsOneWidget,
    );
    expect(find.byKey(const ValueKey('pickup-reached')), findsNothing);
    await _scrollTo(tester, find.textContaining('Arrival recorded at'), delta: -200);
    expect(find.textContaining('Arrival recorded at'), findsOneWidget);
  });

  testWidgets('pickup OTP verification unlocks package check and confirms pickup',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(
        id: 'p1',
        status: 'assigned',
        orderNumber: 'BB-7002',
        reachedRestaurantAt: DateTime.now().subtract(const Duration(minutes: 2)),
      );
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openPickup(tester);

    await _scrollTo(tester, find.text('Verify the pickup OTP to confirm pickup.'));
    expect(find.text('Verify the pickup OTP to confirm pickup.'), findsOneWidget);

    final Finder otpInput = find.descendant(
      of: find.byKey(const ValueKey('pickup-otp-input')),
      matching: find.byType(TextFormField),
    );
    await _scrollTo(tester, otpInput);
    await tester.enterText(otpInput, '1234');
    await tester.pump();

    orders.pickupError = const AppException(
      'Incorrect pickup OTP. Please check the code shown by counter staff.',
      code: 'validation',
    );
    final Finder verify = find.byKey(const ValueKey('pickup-verify-otp'));
    await _scrollTo(tester, verify);
    await tester.tap(verify);
    await tester.pumpAndSettle();

    expect(orders.verifyOtpCalls, hasLength(1));
    expect(orders.verifyOtpCalls.single.id, 'p1');
    expect(orders.verifyOtpCalls.single.otp, '1234');
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('pickup-otp-error'))).data,
      'Incorrect pickup OTP. Please check the code shown by counter staff.',
    );

    orders.pickupError = null;
    await _scrollTo(tester, verify);
    await tester.tap(verify);
    await tester.pumpAndSettle();

    expect(orders.verifyOtpCalls, hasLength(2));
    expect(find.text('Pickup OTP verified. Check the package and confirm pickup.'), findsOneWidget);
    expect(find.byKey(const ValueKey('pickup-verify-otp')), findsNothing);
    await _scrollTo(tester, find.text('Tick the package check to confirm pickup.'));
    expect(find.text('Tick the package check to confirm pickup.'), findsOneWidget);

    // Let the snack bar clear before tapping the lower controls.
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();

    final Finder check = find.byKey(const ValueKey('pickup-package-check'));
    await _scrollTo(tester, check);
    await tester.tap(check);
    await tester.pumpAndSettle();
    expect(tester.widget<CheckboxListTile>(check).value, isTrue);

    final Finder confirm = find.byKey(const ValueKey('pickup-confirm'));
    await _scrollTo(tester, confirm);
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(orders.confirmPickupCalls, <String>['p1']);
    expect(find.text('Pickup confirmed. Head to the customer.'), findsOneWidget);
    expect(find.byKey(const ValueKey('delivery-screen')), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-order-number'))).data,
      '#BB-7002',
    );
    final Finder reached = find.byKey(const ValueKey('delivery-reached'));
    await _scrollTo(tester, reached);
    expect(reached, findsOneWidget);
  });

  testWidgets('pickup screen reports an issue with the selected type and note',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(
        id: 'p1',
        status: 'assigned',
        orderNumber: 'BB-7003',
        reachedRestaurantAt: DateTime.now().subtract(const Duration(minutes: 1)),
      );
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openPickup(tester);

    final Finder report = find.byKey(const ValueKey('pickup-report-issue'));
    await _scrollTo(tester, report);
    await tester.tap(report);
    await tester.pumpAndSettle();

    expect(find.text('Report an issue'), findsWidgets);
    expect(find.text('Missing items'), findsOneWidget);
    expect(find.text('Damaged package'), findsOneWidget);
    expect(find.text('Incorrect order'), findsOneWidget);
    expect(find.text('Restaurant delay'), findsOneWidget);

    final Finder missing = find.byKey(const ValueKey('issue-type-missing_items'));
    await tester.ensureVisible(missing);
    await tester.pumpAndSettle();
    await tester.tap(missing);
    await tester.pumpAndSettle();

    final Finder note = find.byKey(const ValueKey('issue-description'));
    await tester.ensureVisible(note);
    await tester.pumpAndSettle();
    await tester.enterText(note, 'One pack missing from the bag');
    await tester.pump();

    final Finder submit = find.byKey(const ValueKey('issue-submit'));
    await tester.ensureVisible(submit);
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();

    expect(orders.issueCalls, hasLength(1));
    expect(orders.issueCalls.single.id, 'p1');
    expect(orders.issueCalls.single.issueType, 'missing_items');
    expect(orders.issueCalls.single.description, 'One pack missing from the bag');
    expect(find.text('Issue reported. Managers notified.'), findsOneWidget);
  });

  testWidgets('dashboard active delivery opens the pickup screen',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeDashboardRepository dashboard = _FakeDashboardRepository()
      ..summary = _summary(activeStatus: 'assigned');
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(id: 'd1', status: 'assigned', orderNumber: 'BB-1042');
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      dashboard: dashboard,
      orders: orders,
    ));
    await _finishSplash(tester);

    final Finder view = find.text('View delivery');
    await tester.scrollUntilVisible(view, 150, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await tester.tap(view);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('pickup-screen')), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('pickup-order-number'))).data,
      '#BB-1042',
    );
    final Finder reached = find.byKey(const ValueKey('pickup-reached'));
    await _scrollTo(tester, reached);
    expect(reached, findsOneWidget);
  });

  testWidgets('dashboard active delivery opens the delivery screen after pickup',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeDashboardRepository dashboard = _FakeDashboardRepository()
      ..summary = _summary(activeStatus: 'picked_up');
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(id: 'd1', status: 'picked_up', orderNumber: 'BB-1042');
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      dashboard: dashboard,
      orders: orders,
    ));
    await _finishSplash(tester);

    final Finder view = find.text('View delivery');
    await tester.scrollUntilVisible(view, 150, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await tester.tap(view);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('delivery-screen')), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-order-number'))).data,
      '#BB-1042',
    );
  });

  testWidgets('delivery screen shows customer details and records customer arrival',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(
        id: 'dv1',
        status: 'picked_up',
        orderNumber: 'BB-8001',
        customerName: 'Sneha Reddy',
        phone: '9988776655',
        address: 'Madhapur, Hyderabad',
        deliveryNotes: 'Ring the bell twice',
        pickedUpAt: DateTime.now().subtract(const Duration(minutes: 6)),
      );
    final _FakeRiderLauncher launcher = _FakeRiderLauncher();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
      launcher: launcher,
    ));
    await _finishSplash(tester);
    await _openDelivery(tester, id: 'dv1');

    expect(find.byKey(const ValueKey('delivery-screen')), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-order-number'))).data,
      '#BB-8001',
    );
    await _scrollTo(tester, find.byKey(const ValueKey('delivery-customer-name')));
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-customer-name'))).data,
      'Sneha Reddy',
    );
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-customer-phone'))).data,
      '9988776655',
    );
    await _scrollTo(tester, find.byKey(const ValueKey('delivery-instructions')));
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-address'))).data,
      'Madhapur, Hyderabad',
    );
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-instructions'))).data,
      'Ring the bell twice',
    );

    final Finder navigate = find.byKey(const ValueKey('delivery-navigate'));
    await _scrollTo(tester, navigate);
    await tester.tap(navigate);
    await tester.pumpAndSettle();
    expect(launcher.directions, <String>['Madhapur, Hyderabad']);

    final Finder call = find.byKey(const ValueKey('delivery-call'));
    await _scrollTo(tester, call);
    await tester.tap(call);
    await tester.pumpAndSettle();
    expect(launcher.calls, <String>['9988776655']);

    // OTP and confirm stay locked until the rider reaches the customer.
    expect(find.byKey(const ValueKey('delivery-otp-input')), findsNothing);
    final Finder reached = find.byKey(const ValueKey('delivery-reached'));
    await _scrollTo(tester, reached);
    await tester.tap(reached);
    await tester.pumpAndSettle();

    expect(orders.reachedCustomerCalls, <String>['dv1']);
    expect(
      find.text('Customer arrival recorded. Ask the customer for the delivery OTP sent on WhatsApp.'),
      findsOneWidget,
    );
    expect(find.byKey(const ValueKey('delivery-reached')), findsNothing);

    final Finder otpInput = find.descendant(
      of: find.byKey(const ValueKey('delivery-otp-input')),
      matching: find.byType(TextFormField),
    );
    await _scrollTo(tester, otpInput);
    expect(otpInput, findsOneWidget);

    final Finder confirm = find.byKey(const ValueKey('delivery-confirm'));
    await _scrollTo(tester, confirm);
    expect(tester.widget<AppButton>(confirm).onPressed, isNull);
    expect(find.text('Verify the customer delivery OTP to confirm delivery.'), findsOneWidget);
  });

  testWidgets('delivery OTP verification, proof photo and confirm unlock; payment completes the trip',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(
        id: 'dv2',
        status: 'in_transit',
        orderNumber: 'BB-8002',
        reachedCustomerAt: DateTime.now().subtract(const Duration(minutes: 1)),
        pickedUpAt: DateTime.now().subtract(const Duration(minutes: 8)),
      );
    final _FakeProofPhotoPicker proofPicker = _FakeProofPhotoPicker();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
      proofPicker: proofPicker,
    ));
    await _finishSplash(tester);
    await _openDelivery(tester, id: 'dv2');

    final Finder otpInput = find.descendant(
      of: find.byKey(const ValueKey('delivery-otp-input')),
      matching: find.byType(TextFormField),
    );
    await _scrollTo(tester, otpInput);
    await tester.enterText(otpInput, '1234');
    await tester.pump();

    orders.deliveryError = const AppException(
      'Incorrect delivery OTP. Ask the customer for the code sent on WhatsApp.',
      code: 'validation',
    );
    final Finder verify = find.byKey(const ValueKey('delivery-verify-otp'));
    await _scrollTo(tester, verify);
    await tester.tap(verify);
    await tester.pumpAndSettle();

    expect(orders.verifyDeliveryOtpCalls, hasLength(1));
    expect(orders.verifyDeliveryOtpCalls.single.id, 'dv2');
    expect(orders.verifyDeliveryOtpCalls.single.otp, '1234');
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('delivery-otp-error'))).data,
      'Incorrect delivery OTP. Ask the customer for the code sent on WhatsApp.',
    );
    final Finder confirm = find.byKey(const ValueKey('delivery-confirm'));
    await _scrollTo(tester, confirm);
    expect(tester.widget<AppButton>(confirm).onPressed, isNull);

    orders.deliveryError = null;
    final Finder resend = find.byKey(const ValueKey('delivery-resend-otp'));
    await _scrollTo(tester, resend, delta: -200);
    await tester.tap(resend);
    await tester.pumpAndSettle();
    expect(orders.resendDeliveryOtpCalls, <String>['dv2']);
    expect(
      find.text('A new delivery OTP has been sent to the customer on WhatsApp.'),
      findsOneWidget,
    );

    // Let the snack bar clear before tapping the lower controls.
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();

    await _scrollTo(tester, verify, delta: -200);
    await tester.tap(verify);
    await tester.pumpAndSettle();
    expect(orders.verifyDeliveryOtpCalls, hasLength(2));
    expect(find.text('Delivery OTP verified. Add proof or confirm delivery.'), findsOneWidget);
    expect(find.byKey(const ValueKey('delivery-otp-verified')), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();

    final Finder addProof = find.byKey(const ValueKey('delivery-proof-add'));
    await _scrollTo(tester, addProof);
    await tester.tap(addProof);
    await tester.pumpAndSettle();
    expect(proofPicker.calls, 1);
    expect(orders.uploadProofCalls, hasLength(1));
    expect(orders.uploadProofCalls.single.id, 'dv2');
    expect(orders.uploadProofCalls.single.filePath, '/tmp/proof.jpg');
    expect(orders.uploadProofCalls.single.filename, 'proof.jpg');
    expect(find.byKey(const ValueKey('delivery-proof-added')), findsOneWidget);
    expect(find.text('Proof of delivery photo added.'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();

    await _scrollTo(tester, confirm);
    expect(tester.widget<AppButton>(confirm).onPressed, isNotNull);
    await tester.tap(confirm);
    await tester.pumpAndSettle();

    expect(orders.confirmDeliveryCalls, hasLength(1));
    expect(orders.confirmDeliveryCalls.single.id, 'dv2');
    expect(orders.confirmDeliveryCalls.single.otp, '1234');
    expect(
      orders.confirmDeliveryCalls.single.proofUrl,
      'https://example.com/delivery-proofs/dv2/proof.jpg',
    );
    expect(find.text('Delivery confirmed. Order marked as delivered.'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();

    final Finder markPaid = find.byKey(const ValueKey('delivery-mark-paid'));
    await _scrollTo(tester, markPaid);
    await tester.tap(markPaid);
    await tester.pumpAndSettle();

    expect(orders.markPaidCalls, <String>['dv2']);
    expect(find.text('Payment collected. Order complete — great job!'), findsOneWidget);
    expect(find.byKey(const ValueKey('orders-tab-active')), findsOneWidget);
    expect(find.text('No active delivery'), findsOneWidget);
  });

  testWidgets('delivery failure sheet reports the reason and supports returning the parcel',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeOrdersRepository orders = _FakeOrdersRepository()
      ..active = _delivery(
        id: 'dv3',
        status: 'in_transit',
        orderNumber: 'BB-8003',
        reachedCustomerAt: DateTime.now().subtract(const Duration(minutes: 2)),
        pickedUpAt: DateTime.now().subtract(const Duration(minutes: 10)),
      );
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      orders: orders,
    ));
    await _finishSplash(tester);
    await _openDelivery(tester, id: 'dv3');

    final Finder fail = find.byKey(const ValueKey('delivery-fail'));
    await _scrollTo(tester, fail);
    await tester.tap(fail);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('delivery-fail-sheet')), findsOneWidget);
    expect(find.text('Delivery failed'), findsWidgets);
    expect(find.text('Customer not available'), findsOneWidget);
    expect(find.text('Customer unreachable'), findsOneWidget);
    expect(find.text('Wrong address'), findsOneWidget);
    expect(find.text('Customer refused the order'), findsOneWidget);

    final Finder reason = find.byKey(const ValueKey('delivery-fail-reason-customer_not_available'));
    await tester.ensureVisible(reason);
    await tester.pumpAndSettle();
    await tester.tap(reason);
    await tester.pumpAndSettle();

    final Finder note = find.byKey(const ValueKey('delivery-fail-note'));
    await tester.ensureVisible(note);
    await tester.pumpAndSettle();
    await tester.enterText(note, 'Called twice, no answer');
    await tester.pump();

    final Finder submit = find.byKey(const ValueKey('delivery-fail-submit'));
    await tester.ensureVisible(submit);
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();

    expect(orders.failDeliveryCalls, hasLength(1));
    expect(orders.failDeliveryCalls.single.id, 'dv3');
    expect(
      orders.failDeliveryCalls.single.reason,
      'Customer not available — Called twice, no answer',
    );
    expect(find.text('Delivery marked as failed. Managers have been notified.'), findsOneWidget);

    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();

    final Finder markReturned = find.byKey(const ValueKey('delivery-mark-returned'));
    await _scrollTo(tester, markReturned);
    expect(markReturned, findsOneWidget);
    await tester.tap(markReturned);
    await tester.pumpAndSettle();

    expect(orders.returnedCalls, <String>['dv3']);
    expect(find.text('Return recorded. Managers have been notified.'), findsOneWidget);
    expect(find.byKey(const ValueKey('orders-tab-active')), findsOneWidget);
  });

  testWidgets('earnings tab shows period totals, breakdown, chart and payment history',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeEarningsRepository earnings = _FakeEarningsRepository();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      earnings: earnings,
    ));
    await _finishSplash(tester);
    await _openEarningsTab(tester);

    expect(earnings.fetchCount, 1);
    expect(find.byKey(const ValueKey('earnings-screen')), findsOneWidget);
    expect(find.text("Today's earnings"), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-today-total'))).data, '₹210');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-week-total'))).data, '₹950');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-month-total'))).data, '₹3,800');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-all-total'))).data, '₹4,200');
    expect(find.byKey(const ValueKey('earnings-chart')), findsOneWidget);

    // Today's breakdown by default.
    await _scrollTo(tester, find.byKey(const ValueKey('earnings-total')));
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-charges'))).data, '₹160');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-incentives'))).data, '₹30');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-bonuses'))).data, '₹20');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-total'))).data, '₹210');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-cash'))).data, '₹500');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-online'))).data, '₹300');

    // Period selector swaps the breakdown numbers.
    final Finder weekChip = find.byKey(const ValueKey('earnings-period-week'));
    await _scrollTo(tester, weekChip, delta: -200);
    await tester.tap(weekChip);
    await tester.pumpAndSettle();
    await _scrollTo(tester, find.byKey(const ValueKey('earnings-total')));
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-charges'))).data, '₹800');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-total'))).data, '₹950');
    expect(tester.widget<Text>(find.byKey(const ValueKey('earnings-cash'))).data, '₹2,500');

    // Settlement position and handover history.
    final Finder pending = find.byKey(const ValueKey('earnings-pending-settlement'));
    await _scrollTo(tester, pending);
    expect(tester.widget<Text>(pending).data, '₹2,000');
    expect(find.text('₹2,000 handed over'), findsOneWidget);

    // Payment history cards carry order, earning and settlement badge.
    final Finder ph1 = find.byKey(const ValueKey('payment-history-ph1'));
    await _scrollTo(tester, ph1);
    expect(find.descendant(of: ph1, matching: find.text('#BB-5001')), findsOneWidget);
    expect(find.descendant(of: ph1, matching: find.text('+₹60')), findsOneWidget);
    expect(find.descendant(of: ph1, matching: find.text('Settled')), findsOneWidget);

    final Finder ph2 = find.byKey(const ValueKey('payment-history-ph2'));
    await _scrollTo(tester, ph2);
    expect(find.descendant(of: ph2, matching: find.text('#BB-5002')), findsOneWidget);
    expect(find.descendant(of: ph2, matching: find.text('Online')), findsOneWidget);
  });

  testWidgets('earnings tab surfaces load errors and retries', (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeEarningsRepository earnings = _FakeEarningsRepository()
      ..fetchError = const AppException('Earnings service unavailable.', code: 'server');
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      earnings: earnings,
    ));
    await _finishSplash(tester);
    await _openEarningsTab(tester);

    expect(find.text('Could not load your earnings'), findsOneWidget);
    expect(find.text('Earnings service unavailable.'), findsOneWidget);

    earnings.fetchError = null;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('earnings-today-total')), findsOneWidget);
    expect(earnings.fetchCount, 2);
  });

  testWidgets('support screen calls the manager, shows FAQ and opens a ticket',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeSupportRepository support = _FakeSupportRepository();
    final _FakeRiderLauncher launcher = _FakeRiderLauncher();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      support: support,
      launcher: launcher,
    ));
    await _finishSplash(tester);
    await _openSupport(tester);

    expect(support.fetchCount, 1);
    expect(find.byKey(const ValueKey('support-screen')), findsOneWidget);
    expect(find.widgetWithText(AppBar, 'Help & support'), findsOneWidget);

    final Finder managerCard = find.byKey(const ValueKey('support-manager-card'));
    await _scrollTo(tester, managerCard);
    expect(find.descendant(of: managerCard, matching: find.text('Priya Sharma')), findsOneWidget);
    expect(
      find.descendant(of: managerCard, matching: find.textContaining('9876500000')),
      findsOneWidget,
    );

    final Finder callButton = find.byKey(const ValueKey('support-call-manager'));
    await _scrollTo(tester, callButton);
    await tester.tap(callButton);
    await tester.pumpAndSettle();
    expect(launcher.calls, <String>['9876500000']);

    // Existing ticket with manager reply shows in Support history.
    final Finder historyCard = find.byKey(const ValueKey('ticket-t0'));
    await _scrollTo(tester, historyCard);
    expect(find.descendant(of: historyCard, matching: find.text('Payout missing')), findsOneWidget);
    expect(find.descendant(of: historyCard, matching: find.text('Credited today.')), findsOneWidget);
    expect(find.descendant(of: historyCard, matching: find.text('Resolved')), findsOneWidget);

    // FAQ expands to show the answer.
    final Finder sosFaq = find.byKey(const ValueKey('faq-sos'));
    await _scrollTo(tester, sosFaq);
    await tester.tap(sosFaq);
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Use SOS only if you are in danger or face an emergency during a delivery.'),
      findsOneWidget,
    );

    // Open the report sheet from the Delivery issue tile and submit a ticket.
    final Finder reportDelivery = find.byKey(const ValueKey('support-report-delivery'));
    await _scrollTo(tester, reportDelivery, delta: -200);
    await tester.tap(reportDelivery);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('ticket-sheet')), findsOneWidget);
    expect(find.byKey(const ValueKey('ticket-category-delivery_issue')), findsOneWidget);
    await tester.enterText(
      find.descendant(
        of: find.byKey(const ValueKey('ticket-subject')),
        matching: find.byType(TextFormField),
      ),
      'Parcel damaged',
    );
    await tester.enterText(
      find.descendant(
        of: find.byKey(const ValueKey('ticket-description')),
        matching: find.byType(TextFormField),
      ),
      'The biryani box was leaking at pickup.',
    );
    await tester.pump();

    final Finder submit = find.byKey(const ValueKey('ticket-submit'));
    await tester.ensureVisible(submit);
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();

    expect(support.ticketCalls, hasLength(1));
    expect(support.ticketCalls.single.category, 'delivery_issue');
    expect(support.ticketCalls.single.subject, 'Parcel damaged');
    expect(support.ticketCalls.single.description, 'The biryani box was leaking at pickup.');
    expect(find.byKey(const ValueKey('ticket-sheet')), findsNothing);
    expect(find.text('Support ticket submitted. Our team will respond soon.'), findsOneWidget);

    final Finder newTicket = find.byKey(const ValueKey('ticket-t1'));
    await _scrollTo(tester, newTicket);
    expect(find.descendant(of: newTicket, matching: find.text('Parcel damaged')), findsOneWidget);
  });

  testWidgets('emergency SOS needs confirmation and notifies managers',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeSupportRepository support = _FakeSupportRepository();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      support: support,
    ));
    await _finishSplash(tester);
    await _openSupport(tester);

    final Finder sosButton = find.byKey(const ValueKey('support-sos-button'));
    expect(sosButton, findsOneWidget);
    await tester.tap(sosButton);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('support-sos-confirm-dialog')), findsOneWidget);
    expect(
      find.textContaining('Managers and the counter will be notified immediately'),
      findsOneWidget,
    );

    // Cancelling must never trigger the alert.
    await tester.tap(find.byKey(const ValueKey('support-sos-cancel')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('support-sos-confirm-dialog')), findsNothing);
    expect(support.sosCalls, isEmpty);
    expect(find.byKey(const ValueKey('support-sos-active')), findsNothing);

    // Confirming with a note sends the SOS and shows the active alert.
    await tester.tap(sosButton);
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('support-sos-note')), 'Accident near signal');
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('support-sos-confirm')));
    await tester.pumpAndSettle();

    expect(support.sosCalls, hasLength(1));
    expect(support.sosCalls.single.message, 'Accident near signal');
    expect(
      find.text('SOS alert sent. Managers and the counter have been notified with your location.'),
      findsOneWidget,
    );
    final Finder activeAlert = find.byKey(const ValueKey('support-sos-active'));
    expect(activeAlert, findsOneWidget);
    expect(find.descendant(of: activeAlert, matching: find.text('SOS alert active')), findsOneWidget);
  });

  testWidgets('support screen shows a load error and retries', (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeSupportRepository support = _FakeSupportRepository()
      ..fetchError = const AppException('Support is offline right now.', code: 'network');
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      support: support,
    ));
    await _finishSplash(tester);
    await _openSupport(tester);

    expect(find.text('Could not load support'), findsOneWidget);
    expect(find.text('Support is offline right now.'), findsOneWidget);

    support.fetchError = null;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('support-manager-card')), findsOneWidget);
    expect(support.fetchCount, 2);
  });

  testWidgets('shifts screen starts, breaks and ends the shift and switches totals',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeShiftsRepository shifts = _FakeShiftsRepository()
      ..actionError = const AppException('You are not on shift right now.', code: 'bad_request');
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      shifts: shifts,
    ));
    await _finishSplash(tester);
    await _openShifts(tester);

    expect(shifts.fetchCount, 1);
    expect(find.byKey(const ValueKey('shifts-screen')), findsOneWidget);
    expect(find.text('Off duty'), findsOneWidget);

    // API errors are surfaced and leave the rider off duty.
    await tester.tap(find.byKey(const ValueKey('shifts-start')));
    await tester.pumpAndSettle();
    expect(find.text('You are not on shift right now.'), findsOneWidget);
    expect(find.text('Off duty'), findsOneWidget);
    shifts.actionError = null;

    await tester.tap(find.byKey(const ValueKey('shifts-start')));
    await tester.pumpAndSettle();
    expect(find.text('Shift started.'), findsOneWidget);
    expect(find.text('On shift'), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-working-minutes'))).data, '1h 30m');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-break-minutes'))).data, '10m');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-total-minutes'))).data, '1h 40m');

    await tester.tap(find.byKey(const ValueKey('shifts-break-start')));
    await tester.pumpAndSettle();
    expect(find.text('On break'), findsOneWidget);
    expect(find.text('Break started.'), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-break-minutes'))).data, '12m');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-total-minutes'))).data, '1h 42m');

    await tester.tap(find.byKey(const ValueKey('shifts-break-end')));
    await tester.pumpAndSettle();
    expect(find.text('On shift'), findsOneWidget);
    expect(find.text('Back on shift.'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('shifts-end')));
    await tester.pumpAndSettle();
    expect(find.text('Off duty'), findsOneWidget);
    expect(find.text('Shift ended.'), findsOneWidget);
    expect(shifts.actions, <String>['start', 'start', 'break-start', 'break-end', 'end']);
    expect(shifts.fetchCount, 5);

    // Today's working-hour totals by default.
    final Finder workingTotal = find.byKey(const ValueKey('shifts-working-total'));
    await _scrollTo(tester, workingTotal);
    expect(tester.widget<Text>(workingTotal).data, '1h 30m');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-break-total'))).data, '10m');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-count-total'))).data, '1');

    final Finder weekChip = find.byKey(const ValueKey('shifts-period-week'));
    await _scrollTo(tester, weekChip, delta: -200);
    await tester.tap(weekChip);
    await tester.pumpAndSettle();
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-working-total'))).data, '8h');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-break-total'))).data, '45m');
    expect(tester.widget<Text>(find.byKey(const ValueKey('shifts-count-total'))).data, '5');

    // Finished shift is prepended to the history list.
    final Finder newHistory = find.byKey(const ValueKey('shift-history-s2'));
    await _scrollTo(tester, newHistory);
    expect(find.descendant(of: newHistory, matching: find.text('2026-12-21')), findsOneWidget);
    expect(
      find.descendant(of: newHistory, matching: find.text('Working 1h 30m · Break 12m')),
      findsOneWidget,
    );

    final Finder oldHistory = find.byKey(const ValueKey('shift-history-sh1'));
    await _scrollTo(tester, oldHistory);
    expect(find.descendant(of: oldHistory, matching: find.text('2026-12-20')), findsOneWidget);
    expect(
      find.descendant(of: oldHistory, matching: find.text('Working 7h 30m · Break 30m')),
      findsOneWidget,
    );
  });

  testWidgets('performance screen shows rider metrics, period breakdown and attendance',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakePerformanceRepository performance = _FakePerformanceRepository();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      performance: performance,
    ));
    await _finishSplash(tester);

    final Finder card = find.byKey(const ValueKey('dashboard-performance-card'));
    await _scrollTo(tester, card);
    await tester.tap(card);
    await tester.pumpAndSettle();

    expect(performance.fetchCount, 1);
    expect(find.byKey(const ValueKey('performance-screen')), findsOneWidget);
    expect(find.widgetWithText(AppBar, 'Performance'), findsOneWidget);

    final Finder rating = find.byKey(const ValueKey('performance-rating'));
    await _scrollTo(tester, rating);
    expect(tester.widget<Text>(rating).data, '4.7');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-completed'))).data, '90');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-failed'))).data, '4');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-acceptance'))).data, '88.9%');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-avg-time'))).data, '25m');

    final Finder accepted = find.byKey(const ValueKey('performance-accepted'));
    await _scrollTo(tester, accepted);
    expect(tester.widget<Text>(accepted).data, '8');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-rejected'))).data, '1');

    // Today's bucket by default.
    final Finder periodCompleted = find.byKey(const ValueKey('performance-period-completed'));
    await _scrollTo(tester, periodCompleted);
    expect(tester.widget<Text>(periodCompleted).data, '3');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-period-failed'))).data, '0');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-period-avg-time'))).data, '20m');

    // Switching to Week swaps the bucket numbers.
    final Finder weekChip = find.byKey(const ValueKey('performance-period-week'));
    await _scrollTo(tester, weekChip, delta: -200);
    await tester.tap(weekChip);
    await tester.pumpAndSettle();
    await _scrollTo(tester, periodCompleted);
    expect(tester.widget<Text>(periodCompleted).data, '12');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-period-failed'))).data, '1');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-period-avg-time'))).data, '22m');

    // Attendance section.
    final Finder attendanceRate = find.byKey(const ValueKey('performance-attendance-rate'));
    await _scrollTo(tester, attendanceRate);
    expect(tester.widget<Text>(attendanceRate).data, '3.3%');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-attendance-days'))).data, '1/30');
    expect(tester.widget<Text>(find.byKey(const ValueKey('performance-attendance-shifts'))).data, '2');
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('performance-attendance-working'))).data,
      '1h 35m',
    );
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('performance-attendance-break'))).data,
      '15m',
    );
  });

  testWidgets('performance screen surfaces load errors and retries', (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakePerformanceRepository performance = _FakePerformanceRepository()
      ..fetchError = const AppException('Performance service unavailable.', code: 'server');
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      performance: performance,
    ));
    await _finishSplash(tester);
    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();
    final Finder tile = find.byKey(const ValueKey('profile-performance-tile'));
    await tester.ensureVisible(tile);
    await tester.pumpAndSettle();
    await tester.tap(tile);
    await tester.pumpAndSettle();

    expect(find.text('Could not load your performance'), findsOneWidget);
    expect(find.text('Performance service unavailable.'), findsOneWidget);

    performance.fetchError = null;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('performance-rating')), findsOneWidget);
    expect(performance.fetchCount, 2);
  });

  testWidgets('earnings cash handover sheet submits the pending amount and notes',
      (WidgetTester tester) async {
    final _FakeAuthRepository repo = _FakeAuthRepository()..meUser = _ravi;
    final _FakeEarningsRepository earnings = _FakeEarningsRepository();
    await tester.pumpWidget(_buildApp(
      tokens: _MemoryTokenStore('jwt-token'),
      repo: repo,
      earnings: earnings,
    ));
    await _finishSplash(tester);
    await _openEarningsTab(tester);

    expect(earnings.reconciliationFetchCount, 1);
    final Finder button = find.byKey(const ValueKey('earnings-handover-button'));
    await _scrollTo(tester, button);
    expect(button, findsOneWidget);
    await tester.tap(button);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('cash-handover-sheet')), findsOneWidget);
    final Finder amountField = find.descendant(
      of: find.byKey(const ValueKey('handover-amount-field')),
      matching: find.byType(TextFormField),
    );
    expect(tester.widget<TextFormField>(amountField).controller!.text, '2000');

    // Invalid amounts are rejected locally without calling the API.
    await tester.enterText(amountField, 'abc');
    await tester.pump();
    final Finder submit = find.byKey(const ValueKey('handover-submit'));
    await tester.ensureVisible(submit);
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('handover-error')), findsOneWidget);
    expect(find.text('Enter a valid cash amount.'), findsOneWidget);
    expect(earnings.handoverCalls, isEmpty);

    await tester.enterText(amountField, '1950');
    await tester.enterText(
      find.descendant(
        of: find.byKey(const ValueKey('handover-notes-field')),
        matching: find.byType(TextFormField),
      ),
      'Counter closed early',
    );
    await tester.pump();
    await tester.tap(submit);
    await tester.pumpAndSettle();

    expect(earnings.handoverCalls, hasLength(1));
    expect(earnings.handoverCalls.single.submittedAmount, 1950);
    expect(earnings.handoverCalls.single.notes, 'Counter closed early');
    expect(earnings.reconciliationFetchCount, 2);
    expect(find.byKey(const ValueKey('cash-handover-sheet')), findsNothing);
    expect(find.text('Cash handover submitted for manager verification.'), findsOneWidget);
  });
}
