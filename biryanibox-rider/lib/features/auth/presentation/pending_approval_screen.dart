import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../../app/router.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';

/// Shown after a successful registration: the account stays locked until the
/// owner approves it in the ERP.
class PendingApprovalScreen extends StatelessWidget {
  const PendingApprovalScreen({super.key, this.email});

  final String? email;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Application submitted'),
        automaticallyImplyLeading: false,
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.xl,
            AppSpacing.lg,
            AppSpacing.xxl,
          ),
          children: <Widget>[
            const SizedBox(height: AppSpacing.lg),
            Center(
              child: Container(
                height: 88,
                width: 88,
                decoration: const BoxDecoration(
                  color: AppColors.orangeSoft,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.hourglass_top_rounded,
                  color: AppColors.orange,
                  size: 42,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            Text(
              'Your account is awaiting owner approval',
              style: AppTypography.heading,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              email == null
                  ? 'Your rider application has been received. The BiryaniBox owner will review your profile and documents before activating your account.'
                  : 'Your rider application for $email has been received. The BiryaniBox owner will review your profile and documents before activating your account.',
              style: AppTypography.body.copyWith(color: AppColors.darkGrey),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xl),
            const AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  _NextStepRow(
                    icon: Icons.mark_email_read_outlined,
                    text: 'You will be notified once the owner approves your account.',
                  ),
                  SizedBox(height: AppSpacing.md),
                  _NextStepRow(
                    icon: Icons.schedule_rounded,
                    text: 'Approval usually takes a short while during outlet hours.',
                  ),
                  SizedBox(height: AppSpacing.md),
                  _NextStepRow(
                    icon: Icons.login_rounded,
                    text: 'After approval, sign in here with your email and password.',
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.xxl),
            AppButton(
              label: 'Back to sign in',
              icon: Icons.arrow_back_rounded,
              onPressed: () => context.go(AppRoutes.login),
            ),
          ],
        ),
      ),
    );
  }
}

class _NextStepRow extends StatelessWidget {
  const _NextStepRow({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Icon(icon, size: 20, color: AppColors.orange),
        const SizedBox(width: AppSpacing.sm),
        Expanded(child: Text(text, style: AppTypography.body)),
      ],
    );
  }
}
