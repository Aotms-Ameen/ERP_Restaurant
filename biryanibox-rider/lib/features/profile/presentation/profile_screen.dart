import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/router.dart';
import '../../../core/constants/app_constants.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_card.dart';
import '../../auth/application/auth_controller.dart';
import '../../auth/domain/rider_user.dart';

/// Profile tab: signed-in rider summary, placeholder detail entries, a link to
/// the design system preview and sign out.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  void _showComingSoon(BuildContext context) {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('This section arrives in a later step.')));
  }

  Future<void> _signOut(BuildContext context, WidgetRef ref) async {
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text('You will need to sign in again to receive delivery requests.'),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Sign out')),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;

    await ref.read(authControllerProvider.notifier).logout();
    if (!context.mounted) return;
    context.go(AppRoutes.login);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final RiderUser? user = ref.watch(authControllerProvider).user;
    final String name = user?.name ?? 'Rider';
    final String initials = user?.initials ?? 'R';
    final String? vehicleType = user?.profile?.vehicleType ?? user?.vehicleType;
    final List<String> contactLines = <String>[
      if (user?.phone != null && user!.phone!.isNotEmpty) _formatPhone(user.phone!),
      if (user?.email != null && user!.email!.isNotEmpty) user.email!,
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.sm, AppSpacing.lg, AppSpacing.xxl),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            AppCard(
              child: Row(
                children: <Widget>[
                  Container(
                    height: 56,
                    width: 56,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: AppColors.orangeSoft, shape: BoxShape.circle),
                    child: Text(initials, style: AppTypography.subheading.copyWith(color: AppColors.orange)),
                  ),
                  const SizedBox(width: AppSpacing.lg),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(name, style: AppTypography.subheading),
                        if (contactLines.isNotEmpty) ...<Widget>[
                          const SizedBox(height: 2),
                          Text(contactLines.join(' · '), style: AppTypography.caption),
                        ],
                        const SizedBox(height: AppSpacing.sm),
                        AppBadge(
                          label: vehicleType == null ? 'Rider' : 'Rider · $vehicleType',
                          tone: AppBadgeTone.orange,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: <Widget>[
                  _ProfileTile(
                    icon: Icons.badge_outlined,
                    label: 'Personal details',
                    onTap: () => _showComingSoon(context),
                  ),
                  const Divider(indent: AppSpacing.lg, endIndent: AppSpacing.lg),
                  _ProfileTile(
                    icon: Icons.two_wheeler_rounded,
                    label: 'Vehicle details',
                    onTap: () => _showComingSoon(context),
                  ),
                  const Divider(indent: AppSpacing.lg, endIndent: AppSpacing.lg),
                  _ProfileTile(
                    icon: Icons.folder_shared_outlined,
                    label: 'Documents',
                    onTap: () => _showComingSoon(context),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: <Widget>[
                  _ProfileTile(
                    key: const ValueKey('profile-shifts-tile'),
                    icon: Icons.schedule_rounded,
                    label: 'My shifts',
                    onTap: () => context.push(AppRoutes.shifts),
                  ),
                  const Divider(indent: AppSpacing.lg, endIndent: AppSpacing.lg),
                  _ProfileTile(
                    key: const ValueKey('profile-performance-tile'),
                    icon: Icons.insights_rounded,
                    label: 'Performance',
                    onTap: () => context.push(AppRoutes.performance),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: <Widget>[
                  _ProfileTile(
                    icon: Icons.support_agent_rounded,
                    label: 'Help & support',
                    onTap: () => context.push(AppRoutes.support),
                  ),
                  const Divider(indent: AppSpacing.lg, endIndent: AppSpacing.lg),
                  _ProfileTile(
                    icon: Icons.palette_outlined,
                    label: 'Design system preview',
                    onTap: () => context.push(AppRoutes.designSystem),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            AppCard(
              padding: EdgeInsets.zero,
              child: _ProfileTile(
                icon: Icons.logout_rounded,
                label: 'Sign out',
                iconColor: AppColors.error,
                labelColor: AppColors.error,
                onTap: () => _signOut(context, ref),
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            Center(child: Text('${AppConstants.appName} · v${AppConstants.appVersion}', style: AppTypography.caption)),
          ],
        ),
      ),
    );
  }
}

String _formatPhone(String raw) {
  final String digits = raw.replaceAll(RegExp(r'\D'), '');
  final String local = digits.length > 10 ? digits.substring(digits.length - 10) : digits;
  if (local.length != 10) return raw;
  return '+91 ${local.substring(0, 5)} ${local.substring(5)}';
}

class _ProfileTile extends StatelessWidget {
  const _ProfileTile({super.key, required this.icon, required this.label, this.onTap, this.iconColor, this.labelColor});

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final Color? iconColor;
  final Color? labelColor;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      onTap: onTap,
      leading: Icon(icon, size: 22, color: iconColor),
      title: Text(label, style: TextStyle(color: labelColor)),
      trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.grey400, size: 22),
      contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: 2),
    );
  }
}
