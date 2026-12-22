import 'package:material_ui/material_ui.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/state_views.dart';
import '../../../core/widgets/stat_card.dart';

/// Living style guide: colours, typography, buttons, inputs, badges, cards and
/// state views. Reached from the dashboard or Profile tab.
class DesignSystemScreen extends StatefulWidget {
  const DesignSystemScreen({super.key});

  @override
  State<DesignSystemScreen> createState() => _DesignSystemScreenState();
}

class _DesignSystemScreenState extends State<DesignSystemScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _emailController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Design system')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.sm,
          AppSpacing.lg,
          AppSpacing.xxxl,
        ),
        children: <Widget>[
          const _Section(
            title: 'Colours',
            child: Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: <Widget>[
                _SwatchTile(name: 'White', hex: '#FFFFFF', color: AppColors.white),
                _SwatchTile(name: 'Orange', hex: '#FF7900', color: AppColors.orange),
                _SwatchTile(name: 'Black', hex: '#171717', color: AppColors.black),
                _SwatchTile(name: 'Light grey', hex: '#F5F5F5', color: AppColors.lightGrey),
                _SwatchTile(name: 'Dark grey', hex: '#404040', color: AppColors.darkGrey),
                _SwatchTile(name: 'Success', hex: '#16A34A', color: AppColors.success),
                _SwatchTile(name: 'Error', hex: '#DC2626', color: AppColors.error),
                _SwatchTile(name: 'Warning', hex: '#F59E0B', color: AppColors.warning),
                _SwatchTile(name: 'Border', hex: '#E5E5E5', color: AppColors.border),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          _Section(
            title: 'Typography',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text('Main heading Â· 24 Bold', style: AppTypography.heading),
                const SizedBox(height: AppSpacing.sm),
                Text('Section heading Â· 18 SemiBold', style: AppTypography.section),
                const SizedBox(height: AppSpacing.sm),
                Text('Subheading Â· 16 SemiBold', style: AppTypography.subheading),
                const SizedBox(height: AppSpacing.sm),
                Text('Body text Â· 16 Regular', style: AppTypography.bodyLarge),
                const SizedBox(height: AppSpacing.sm),
                Text('Default body Â· 14 Regular', style: AppTypography.body),
                const SizedBox(height: AppSpacing.sm),
                Text('Caption Â· 12 Regular', style: AppTypography.caption),
                const SizedBox(height: AppSpacing.md),
                Text(
                  'à°¬à°¿à°°à±à°¯à°¾à°¨à±€ à°¬à°¾à°•à±à°¸à± à°°à±ˆà°¡à°°à± â€” à°†à°°à±à°¡à°°à± à°µà°¿à°µà°°à°¾à°²à±',
                  style: AppTypography.subheading,
                ),
                const SizedBox(height: 2),
                Text('Telugu fallback Â· Noto Sans Telugu', style: AppTypography.caption),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          _Section(
            title: 'Buttons',
            child: Column(
              children: <Widget>[
                AppButton(label: 'Accept delivery', icon: Icons.check_rounded, onPressed: () {}),
                const SizedBox(height: AppSpacing.md),
                AppButton(
                  label: 'Confirm pickup',
                  variant: AppButtonVariant.secondary,
                  icon: Icons.inventory_2_outlined,
                  onPressed: () {},
                ),
                const SizedBox(height: AppSpacing.md),
                AppButton(
                  label: 'Complete delivery',
                  variant: AppButtonVariant.danger,
                  icon: Icons.flag_outlined,
                  onPressed: () {},
                ),
                const SizedBox(height: AppSpacing.md),
                AppButton(
                  label: 'Loading state',
                  isLoading: true,
                  onPressed: () {},
                ),
                const SizedBox(height: AppSpacing.md),
                const AppButton(label: 'Disabled', onPressed: null),
                const SizedBox(height: AppSpacing.sm),
                AppButton(
                  label: 'View details',
                  variant: AppButtonVariant.ghost,
                  onPressed: () {},
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          _Section(
            title: 'Inputs',
            child: Form(
              key: _formKey,
              child: Column(
                children: <Widget>[
                  const AppTextField(
                    label: 'Full name',
                    hint: 'Ravi Kumar',
                    prefixIcon: Icon(Icons.person_outline_rounded, size: 20),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  const AppTextField(
                    label: 'Mobile number',
                    hint: '98765 43210',
                    keyboardType: TextInputType.phone,
                    prefixIcon: Icon(Icons.phone_outlined, size: 20),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  AppTextField(
                    label: 'Email address',
                    hint: 'rider@biryanibox.com',
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    prefixIcon: const Icon(Icons.mail_outline_rounded, size: 20),
                    validator: Validators.email,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  AppButton(
                    label: 'Validate fields',
                    variant: AppButtonVariant.secondary,
                    onPressed: () => _formKey.currentState?.validate(),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const _Section(
            title: 'Badges',
            child: Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: <Widget>[
                AppBadge(label: 'Pending'),
                AppBadge(label: 'Assigned', tone: AppBadgeTone.orange),
                AppBadge(label: 'Picked up', tone: AppBadgeTone.orange, icon: Icons.delivery_dining_rounded),
                AppBadge(label: 'Delivered', tone: AppBadgeTone.success, icon: Icons.check_circle_outline_rounded),
                AppBadge(label: 'Failed', tone: AppBadgeTone.error, icon: Icons.error_outline_rounded),
                AppBadge(label: 'Warning', tone: AppBadgeTone.warning),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const _Section(
            title: 'Cards',
            child: Column(
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(
                      child: StatCard(
                        label: "Today's earnings",
                        value: 'â‚¹1,240',
                        icon: Icons.currency_rupee_rounded,
                        accent: AppColors.orange,
                      ),
                    ),
                    SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: StatCard(
                        label: 'Completed deliveries',
                        value: '08',
                        icon: Icons.check_circle_outline_rounded,
                        accent: AppColors.success,
                      ),
                    ),
                  ],
                ),
                SizedBox(height: AppSpacing.md),
                AppCard(
                  child: Row(
                    children: <Widget>[
                      Icon(Icons.storefront_rounded, color: AppColors.darkGrey, size: 20),
                      SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text('AppCard', style: AppTypography.subheading),
                            SizedBox(height: 2),
                            Text('White surface, 1 px border, 12 px radius.', style: AppTypography.caption),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const _Section(
            title: 'States',
            child: Column(
              children: <Widget>[
                AppCard(
                  padding: EdgeInsets.zero,
                  child: AppLoadingView(message: 'Loading deliveries...'),
                ),
                SizedBox(height: AppSpacing.md),
                AppCard(
                  padding: EdgeInsets.zero,
                  child: AppEmptyView(
                    icon: Icons.inbox_outlined,
                    title: 'No pending requests',
                    message: 'New delivery requests will appear here.',
                  ),
                ),
                SizedBox(height: AppSpacing.md),
                AppCard(
                  padding: EdgeInsets.zero,
                  child: AppErrorView(
                    message: 'Could not reach the server. Check your connection.',
                    onRetry: _noop,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  static void _noop() {}
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(title, style: AppTypography.section),
        const SizedBox(height: AppSpacing.md),
        child,
      ],
    );
  }
}

class _SwatchTile extends StatelessWidget {
  const _SwatchTile({required this.name, required this.hex, required this.color});

  final String name;
  final String hex;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 104,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            height: 48,
            decoration: BoxDecoration(
              color: color,
              borderRadius: AppRadius.smAll,
              border: Border.all(color: AppColors.border),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            name,
            style: AppTypography.caption.copyWith(
              color: AppColors.black,
              fontWeight: FontWeight.w600,
            ),
          ),
          Text(hex, style: AppTypography.caption.copyWith(fontSize: 11)),
        ],
      ),
    );
  }
}
