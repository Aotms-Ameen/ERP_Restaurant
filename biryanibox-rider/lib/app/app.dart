import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/constants/app_constants.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/application/auth_controller.dart';
import '../features/notifications/application/push_coordinator.dart';
import 'router.dart';

class BiryaniBoxRiderApp extends ConsumerStatefulWidget {
  const BiryaniBoxRiderApp({super.key});

  @override
  ConsumerState<BiryaniBoxRiderApp> createState() => _BiryaniBoxRiderAppState();
}

class _BiryaniBoxRiderAppState extends ConsumerState<BiryaniBoxRiderApp> {
  final GlobalKey<ScaffoldMessengerState> _messengerKey = GlobalKey<ScaffoldMessengerState>();
  late final AuthRouterRefresh _routerRefresh;
  late final GoRouter _router;
  late final PushCoordinator _pushCoordinator;

  @override
  void initState() {
    super.initState();
    _routerRefresh = AuthRouterRefresh();
    _router = createAppRouter(
      readAuthStatus: () => ref.read(authControllerProvider).status,
      refreshListenable: _routerRefresh,
    );
    _pushCoordinator = PushCoordinator(
      ref: ref,
      router: _router,
      messengerKey: _messengerKey,
    );
  }

  @override
  void dispose() {
    _pushCoordinator.stop();
    _router.dispose();
    _routerRefresh.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // Re-run the redirect guard only when the session flips between
    // signed-in / signed-out (form errors do not move the user).
    ref.listen<AuthState>(authControllerProvider, (AuthState? previous, AuthState next) {
      if (previous?.status != next.status) {
        _routerRefresh.refresh();
        if (next.status == AuthStatus.authenticated) {
          unawaited(_pushCoordinator.start());
        } else if (previous?.status == AuthStatus.authenticated) {
          _pushCoordinator.stop();
        }
      }
    });

    return MaterialApp.router(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: _messengerKey,
      theme: AppTheme.light,
      routerConfig: _router,
    );
  }
}
