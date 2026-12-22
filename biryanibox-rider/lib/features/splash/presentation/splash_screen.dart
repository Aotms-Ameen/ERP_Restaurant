import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../../app/router.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/widgets/app_button.dart';
import '../../auth/application/auth_controller.dart';

/// Brand splash with loading animation. Verifies the stored session against
/// `GET /api/riders/me` and then routes to the dashboard or the login screen.
/// Firebase messaging setup joins this bootstrap in the notifications step.
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  /// Keeps the brand visible for at least a moment even on a fast network.
  static const Duration _minimumDisplay = Duration(milliseconds: 1200);

  bool _checking = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _waitForMinimumDisplay(Stopwatch watch) async {
    final Duration remaining = _minimumDisplay - watch.elapsed;
    if (remaining > Duration.zero) {
      await Future<void>.delayed(remaining);
    }
  }

  Future<void> _bootstrap() async {
    final Stopwatch watch = Stopwatch()..start();
    try {
      final bool authenticated =
          await ref.read(authControllerProvider.notifier).restoreSession();
      await _waitForMinimumDisplay(watch);
      if (!mounted) return;
      context.go(authenticated ? AppRoutes.home : AppRoutes.login);
    } on AppException catch (err) {
      await _waitForMinimumDisplay(watch);
      if (!mounted) return;
      setState(() {
        _checking = false;
        _error = err.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _checking = false;
        _error = 'Could not check your session. Please try again.';
      });
    }
  }

  void _retry() {
    setState(() {
      _checking = true;
      _error = null;
    });
    _bootstrap();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xxl),
          child: Column(
            children: <Widget>[
              const Spacer(),
              Container(
                height: 96,
                width: 96,
                decoration: BoxDecoration(
                  color: AppColors.orange,
                  borderRadius: BorderRadius.circular(28),
                  boxShadow: <BoxShadow>[
                    BoxShadow(
                      color: AppColors.orange.withValues(alpha: 0.28),
                      blurRadius: 28,
                      offset: const Offset(0, 12),
                    ),
                  ],
                ),
                child: const Icon(
                  Icons.delivery_dining_rounded,
                  color: AppColors.white,
                  size: 52,
                ),
              ),
              const SizedBox(height: AppSpacing.xxl),
              Text(
                AppConstants.appName,
                style: AppTypography.heading,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                AppConstants.appTagline,
                style: AppTypography.body.copyWith(color: AppColors.darkGrey),
                textAlign: TextAlign.center,
              ),
              const Spacer(),
              if (_error != null) ...<Widget>[
                Container(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  decoration: BoxDecoration(
                    color: AppColors.errorSoft,
                    borderRadius: AppRadius.mdAll,
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      const Icon(Icons.wifi_off_rounded, color: AppColors.error, size: 20),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(
                          _error!,
                          style: AppTypography.caption.copyWith(color: AppColors.error),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                AppButton(
                  label: 'Try again',
                  icon: Icons.refresh_rounded,
                  onPressed: _retry,
                ),
              ] else ...<Widget>[
                const SizedBox(
                  height: 24,
                  width: 24,
                  child: CircularProgressIndicator(strokeWidth: 2.6),
                ),
                const SizedBox(height: AppSpacing.md),
                Text(
                  _checking ? 'Checking your session…' : 'Loading…',
                  style: AppTypography.caption,
                ),
              ],
              const SizedBox(height: AppSpacing.lg),
              Text('v${AppConstants.appVersion}', style: AppTypography.caption),
            ],
          ),
        ),
      ),
    );
  }
}
