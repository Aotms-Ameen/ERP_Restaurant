import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';
import '../features/auth/application/auth_controller.dart';
import '../features/auth/presentation/login_screen.dart';
import '../features/auth/presentation/pending_approval_screen.dart';
import '../features/auth/presentation/register_screen.dart';
import '../features/dashboard/presentation/dashboard_screen.dart';
import '../features/delivery/presentation/delivery_screen.dart';
import '../features/design_system/presentation/design_system_screen.dart';
import '../features/earnings/presentation/earnings_screen.dart';
import '../features/notifications/presentation/notifications_screen.dart';
import '../features/orders/presentation/orders_screen.dart';
import '../features/performance/presentation/performance_screen.dart';
import '../features/pickup/presentation/pickup_screen.dart';
import '../features/profile/presentation/profile_screen.dart';
import '../features/shifts/presentation/shifts_screen.dart';
import '../features/splash/presentation/splash_screen.dart';
import '../features/support/presentation/support_screen.dart';
import 'app_shell.dart';

abstract final class AppRoutes {
  static const String splash = '/';
  static const String login = '/login';
  static const String register = '/register';
  static const String pendingApproval = '/register/pending';
  static const String home = '/home';
  static const String orders = '/orders';
  static const String earnings = '/earnings';
  static const String profile = '/profile';
  static const String notifications = '/notifications';
  static const String pickup = '/pickup';
  static const String delivery = '/delivery';
  static const String support = '/support';
  static const String designSystem = '/design-system';
  static const String shifts = '/shifts';
  static const String performance = '/performance';
}

/// Bridges Riverpod auth-state changes to GoRouter's refreshListenable so the
/// redirect guard below runs whenever a rider signs in or signs out.
class AuthRouterRefresh extends ChangeNotifier {
  void refresh() => notifyListeners();
}

/// Builds a fresh router per app instance (also keeps widget tests isolated).
///
/// [readAuthStatus] is supplied by the app widget; when omitted every route is
/// open, which keeps plain router tests simple.
GoRouter createAppRouter({
  AuthStatus Function()? readAuthStatus,
  Listenable? refreshListenable,
}) {
  AuthStatus currentStatus() => readAuthStatus?.call() ?? AuthStatus.unknown;
  // Target location from an external `/rider?...` deep link (WhatsApp alert),
  // remembered while the stored session restores or the rider signs in.
  String? pendingDeepLink;

  return GoRouter(
    initialLocation: AppRoutes.splash,
    refreshListenable: refreshListenable,
    redirect: (BuildContext context, GoRouterState state) {
      final Uri uri = state.uri;
      final bool isRiderDeepLink = uri.path == '/rider' || uri.path == '/rider/';
      final String? deepLinkTarget = isRiderDeepLink
          ? (uri.hasQuery ? '${AppRoutes.orders}?${uri.query}' : AppRoutes.orders)
          : null;
      if (readAuthStatus == null) return deepLinkTarget;

      final AuthStatus status = currentStatus();
      final String location = state.matchedLocation;
      final bool onSplash = location == AppRoutes.splash;
      final bool onAuthPage = location == AppRoutes.login ||
          location == AppRoutes.register ||
          location == AppRoutes.pendingApproval;

      // Session still being restored: only the splash screen may be visible.
      if (status == AuthStatus.unknown) {
        if (deepLinkTarget != null) pendingDeepLink = deepLinkTarget;
        return onSplash ? null : AppRoutes.splash;
      }

      if (status == AuthStatus.unauthenticated) {
        if (deepLinkTarget != null) pendingDeepLink = deepLinkTarget;
        if (onSplash || onAuthPage || location == AppRoutes.designSystem) return null;
        return AppRoutes.login;
      }

      if (deepLinkTarget != null) return deepLinkTarget;

      // Approved riders never land back on the sign-in or sign-up screens;
      // resume a pending WhatsApp deep link as soon as they are signed in.
      if (location == AppRoutes.login || location == AppRoutes.register) {
        final String? target = pendingDeepLink;
        if (target != null) {
          pendingDeepLink = null;
          return target;
        }
        return AppRoutes.home;
      }
      if (location == AppRoutes.home && pendingDeepLink != null) {
        final String target = pendingDeepLink!;
        pendingDeepLink = null;
        return target;
      }
      return null;
    },
    routes: <RouteBase>[
      GoRoute(
        path: AppRoutes.splash,
        builder: (BuildContext context, GoRouterState state) => const SplashScreen(),
      ),
      GoRoute(
        path: AppRoutes.login,
        builder: (BuildContext context, GoRouterState state) => const LoginScreen(),
      ),
      GoRoute(
        path: AppRoutes.register,
        builder: (BuildContext context, GoRouterState state) => const RegisterScreen(),
      ),
      GoRoute(
        path: AppRoutes.pendingApproval,
        builder: (BuildContext context, GoRouterState state) => PendingApprovalScreen(
          email: state.extra is String ? state.extra as String : null,
        ),
      ),
      StatefulShellRoute.indexedStack(
        builder: (BuildContext context, GoRouterState state, StatefulNavigationShell navigationShell) {
          return AppShell(navigationShell: navigationShell);
        },
        branches: <StatefulShellBranch>[
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.home,
                builder: (BuildContext context, GoRouterState state) => const DashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.orders,
                builder: (BuildContext context, GoRouterState state) => const OrdersScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.earnings,
                builder: (BuildContext context, GoRouterState state) => const EarningsScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.profile,
                builder: (BuildContext context, GoRouterState state) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: AppRoutes.notifications,
        builder: (BuildContext context, GoRouterState state) => const NotificationsScreen(),
      ),
      GoRoute(
        path: AppRoutes.pickup,
        builder: (BuildContext context, GoRouterState state) => PickupScreen(
          deliveryId: state.uri.queryParameters['id'],
        ),
      ),
      GoRoute(
        path: AppRoutes.delivery,
        builder: (BuildContext context, GoRouterState state) => DeliveryScreen(
          deliveryId: state.uri.queryParameters['id'],
        ),
      ),
      GoRoute(
        path: AppRoutes.support,
        builder: (BuildContext context, GoRouterState state) => const SupportScreen(),
      ),
      GoRoute(
        path: AppRoutes.shifts,
        builder: (BuildContext context, GoRouterState state) => const ShiftsScreen(),
      ),
      GoRoute(
        path: AppRoutes.performance,
        builder: (BuildContext context, GoRouterState state) => const PerformanceScreen(),
      ),
      GoRoute(
        path: AppRoutes.designSystem,
        builder: (BuildContext context, GoRouterState state) => const DesignSystemScreen(),
      ),
    ],
  );
}
