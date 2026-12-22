import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/rider_launcher.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/section_header.dart';
import '../../../core/widgets/state_views.dart';
import '../application/support_controller.dart';
import '../domain/support_models.dart';

IconData _categoryIcon(SupportCategory category) {
  return switch (category) {
    SupportCategory.deliveryIssue => Icons.delivery_dining_rounded,
    SupportCategory.restaurantIssue => Icons.storefront_rounded,
    SupportCategory.payment => Icons.payments_rounded,
    SupportCategory.account => Icons.badge_outlined,
    SupportCategory.app => Icons.phone_android_rounded,
    SupportCategory.other => Icons.more_horiz_rounded,
  };
}

AppBadgeTone _ticketTone(String status) {
  switch (status.trim().toLowerCase()) {
    case 'open':
      return AppBadgeTone.warning;
    case 'in_review':
      return AppBadgeTone.orange;
    case 'resolved':
      return AppBadgeTone.success;
    default:
      return AppBadgeTone.neutral;
  }
}

/// Help & support screen: emergency SOS with a confirmation step, manager
/// contact, issue reporting (support tickets), ticket history and FAQ.
class SupportScreen extends ConsumerStatefulWidget {
  const SupportScreen({super.key});

  @override
  ConsumerState<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends ConsumerState<SupportScreen> {
  final TextEditingController _sosNoteController = TextEditingController();

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      ref.read(supportControllerProvider.notifier).load();
    });
  }

  @override
  void dispose() {
    _sosNoteController.dispose();
    super.dispose();
  }

  Future<void> _confirmSos() async {
    _sosNoteController.clear();
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) {
        return AlertDialog(
          key: const ValueKey('support-sos-confirm-dialog'),
          title: const Row(
            children: <Widget>[
              Icon(Icons.sos_rounded, color: AppColors.error),
              SizedBox(width: AppSpacing.sm),
              Expanded(child: Text('Send SOS alert?')),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const Text(
                'Managers and the counter will be notified immediately with your location and active delivery. Use this only in a real emergency.',
                style: AppTypography.body,
              ),
              const SizedBox(height: AppSpacing.md),
              TextField(
                key: const ValueKey('support-sos-note'),
                controller: _sosNoteController,
                maxLines: 2,
                maxLength: 200,
                style: AppTypography.bodyLarge,
                decoration: const InputDecoration(
                  hintText: 'Optional note (e.g. accident, unsafe location)',
                  counterText: '',
                ),
              ),
            ],
          ),
          actions: <Widget>[
            TextButton(
              key: const ValueKey('support-sos-cancel'),
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              key: const ValueKey('support-sos-confirm'),
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.error,
                foregroundColor: AppColors.white,
              ),
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: const Text('Send SOS alert'),
            ),
          ],
        );
      },
    );
    if (confirmed != true || !mounted) return;

    final String note = _sosNoteController.text.trim();
    _sosNoteController.clear();
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      final SosResult result = await ref
          .read(supportControllerProvider.notifier)
          .sendSos(message: note.isEmpty ? null : note);
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(result.message)));
    } on AppException catch (err) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Could not send the SOS alert. Please try again.')));
    }
  }

  Future<void> _callManager(String phone) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    final bool launched = await ref.read(riderLauncherProvider).call(phone);
    if (!launched && mounted) {
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Could not open the phone dialer.')));
    }
  }

  Future<void> _openTicketSheet(SupportCategory initialCategory) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    final bool? submitted = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.lg)),
      ),
      builder: (BuildContext sheetContext) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(sheetContext).bottom),
        child: _TicketSheet(initialCategory: initialCategory),
      ),
    );
    if (submitted == true) {
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: Text('Support ticket submitted. Our team will respond soon.')),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final SupportState state = ref.watch(supportControllerProvider);
    return Scaffold(
      key: const ValueKey('support-screen'),
      appBar: AppBar(title: const Text('Help & support')),
      body: _buildBody(state),
    );
  }

  Widget _buildBody(SupportState state) {
    final SupportOverview? overview = state.overview;
    if (overview == null) {
      if (state.status == SupportStatus.error) {
        return AppErrorView(
          title: 'Could not load support',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(supportControllerProvider.notifier).load(),
        );
      }
      return const AppLoadingView(message: 'Loading support…');
    }

    final ManagerContact? manager = overview.manager;
    final String? phone = manager?.phone ?? overview.restaurantPhone;
    final String callLabel = phone == null
        ? 'Call unavailable'
        : (manager != null && manager.phone != null ? 'Call ${manager.name}' : 'Call restaurant');

    return RefreshIndicator(
      onRefresh: () => ref.read(supportControllerProvider.notifier).refresh(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          _SosCard(
            activeSos: overview.activeSos,
            isSending: state.isSendingSos,
            onPressed: state.isSendingSos ? null : _confirmSos,
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Contact manager'),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            key: const ValueKey('support-manager-card'),
            padding: EdgeInsets.zero,
            child: Column(
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Row(
                    children: <Widget>[
                      Container(
                        height: 44,
                        width: 44,
                        decoration: const BoxDecoration(
                          color: AppColors.orangeSoft,
                          borderRadius: AppRadius.smAll,
                        ),
                        child: const Icon(Icons.support_agent_rounded, color: AppColors.orange),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              manager?.name ?? 'Restaurant manager',
                              style: AppTypography.subheading,
                            ),
                            const SizedBox(height: 2),
                            Text(
                              manager == null
                                  ? 'No manager contact is available right now.'
                                  : '${manager.roleLabel}${manager.phone != null ? ' · ${manager.phone}' : ''}',
                              style: AppTypography.caption,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1, indent: AppSpacing.lg, endIndent: AppSpacing.lg, color: AppColors.border),
                Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: AppButton(
                    key: const ValueKey('support-call-manager'),
                    label: callLabel,
                    variant: AppButtonVariant.secondary,
                    icon: Icons.call_rounded,
                    onPressed: phone == null ? null : () => _callManager(phone),
                  ),
                ),
                const Divider(height: 1, indent: AppSpacing.lg, endIndent: AppSpacing.lg, color: AppColors.border),
                ListTile(
                  key: const ValueKey('support-customer-contact'),
                  leading: const Icon(Icons.person_pin_circle_outlined, size: 22),
                  title: const Text('Customer contact', style: AppTypography.bodyStrong),
                  subtitle: const Text(
                    'Call the customer from your active delivery.',
                    style: AppTypography.caption,
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.grey400, size: 22),
                  contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: 2),
                  onTap: () => context.go(AppRoutes.orders),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Report an issue'),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: <Widget>[
                _IssueTile(
                  key: const ValueKey('support-report-delivery'),
                  icon: Icons.delivery_dining_rounded,
                  title: 'Delivery issue',
                  subtitle: 'Parcel, address or OTP problem',
                  onTap: () => _openTicketSheet(SupportCategory.deliveryIssue),
                ),
                const Divider(height: 1, indent: AppSpacing.lg, endIndent: AppSpacing.lg, color: AppColors.border),
                _IssueTile(
                  key: const ValueKey('support-report-restaurant'),
                  icon: Icons.storefront_rounded,
                  title: 'Restaurant issue',
                  subtitle: 'Pickup, packing or counter problem',
                  onTap: () => _openTicketSheet(SupportCategory.restaurantIssue),
                ),
                const Divider(height: 1, indent: AppSpacing.lg, endIndent: AppSpacing.lg, color: AppColors.border),
                _IssueTile(
                  key: const ValueKey('support-report-other'),
                  icon: Icons.more_horiz_rounded,
                  title: 'Other issue',
                  subtitle: 'Payment, account or app problem',
                  onTap: () => _openTicketSheet(SupportCategory.other),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          SectionHeader(
            title: overview.tickets.isEmpty
                ? 'Support history'
                : 'Support history (${overview.tickets.length})',
          ),
          const SizedBox(height: AppSpacing.md),
          if (overview.tickets.isEmpty)
            const AppCard(
              child: Text('No support tickets yet.', style: AppTypography.caption),
            )
          else
            for (final SupportTicket ticket in overview.tickets)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.md),
                child: _TicketCard(ticket: ticket),
              ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'FAQ'),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: <Widget>[
                for (int i = 0; i < overview.faq.length; i++) ...<Widget>[
                  if (i > 0)
                    const Divider(height: 1, indent: AppSpacing.lg, endIndent: AppSpacing.lg, color: AppColors.border),
                  ExpansionTile(
                    key: ValueKey('faq-${overview.faq[i].id}'),
                    title: Text(overview.faq[i].question, style: AppTypography.bodyStrong),
                    iconColor: AppColors.orange,
                    collapsedIconColor: AppColors.darkGrey,
                    childrenPadding: const EdgeInsets.fromLTRB(
                      AppSpacing.lg,
                      0,
                      AppSpacing.lg,
                      AppSpacing.lg,
                    ),
                    expandedCrossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(overview.faq[i].answer, style: AppTypography.caption),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SosCard extends StatelessWidget {
  const _SosCard({required this.activeSos, required this.isSending, required this.onPressed});

  final SosAlert? activeSos;
  final bool isSending;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final SosAlert? alert = activeSos;
    return AppCard(
      color: AppColors.errorSoft,
      borderColor: AppColors.error.withValues(alpha: 0.35),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                height: 44,
                width: 44,
                decoration: BoxDecoration(
                  color: AppColors.error.withValues(alpha: 0.12),
                  borderRadius: AppRadius.smAll,
                ),
                child: const Icon(Icons.sos_rounded, color: AppColors.error),
              ),
              const SizedBox(width: AppSpacing.md),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text('Emergency SOS', style: AppTypography.subheading),
                    SizedBox(height: 2),
                    Text(
                      'Share your location and active trip with managers instantly.',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (alert != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Container(
              key: const ValueKey('support-sos-active'),
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: AppRadius.smAll,
                border: Border.all(color: AppColors.error.withValues(alpha: 0.4)),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const Icon(Icons.warning_amber_rounded, size: 20, color: AppColors.error),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            const Expanded(
                              child: Text('SOS alert active', style: AppTypography.bodyStrong),
                            ),
                            AppBadge(
                              label: alert.statusLabel,
                              tone: alert.isAcknowledged ? AppBadgeTone.warning : AppBadgeTone.error,
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          alert.isAcknowledged
                              ? 'A manager acknowledged your alert and is responding.'
                              : 'Managers and the counter have been notified. Stay where you are if it is safe.',
                          style: AppTypography.caption,
                        ),
                        if (alert.createdAt != null) ...<Widget>[
                          const SizedBox(height: 4),
                          Text(
                            timeAgo(alert.createdAt!),
                            style: AppTypography.caption.copyWith(color: AppColors.grey400),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          AppButton(
            key: const ValueKey('support-sos-button'),
            label: alert == null ? 'Emergency SOS' : 'Send SOS again',
            variant: AppButtonVariant.danger,
            icon: Icons.sos_rounded,
            isLoading: isSending,
            onPressed: onPressed,
          ),
          const SizedBox(height: AppSpacing.sm),
          const Text(
            'Only use SOS in a real emergency. Misuse can pause your account.',
            style: AppTypography.caption,
          ),
        ],
      ),
    );
  }
}

class _IssueTile extends StatelessWidget {
  const _IssueTile({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      onTap: onTap,
      leading: Icon(icon, size: 22, color: AppColors.orange),
      title: Text(title, style: AppTypography.bodyStrong),
      subtitle: Text(subtitle, style: AppTypography.caption),
      trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.grey400, size: 22),
      contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: 2),
    );
  }
}

class _TicketCard extends StatelessWidget {
  const _TicketCard({required this.ticket});

  final SupportTicket ticket;

  @override
  Widget build(BuildContext context) {
    final DateTime? created = ticket.createdAt;
    final List<String> meta = <String>[
      if (ticket.orderNumber != null) 'Order #${ticket.orderNumber}',
      if (created != null) timeAgo(created),
    ];

    return AppCard(
      key: ValueKey('ticket-${ticket.id}'),
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(_categoryIcon(ticket.categoryType), size: 16, color: AppColors.darkGrey),
              const SizedBox(width: 6),
              Expanded(
                child: Text(ticket.categoryType.label, style: AppTypography.caption),
              ),
              AppBadge(label: ticket.statusLabel, tone: _ticketTone(ticket.status)),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(ticket.subject, style: AppTypography.bodyStrong),
          const SizedBox(height: 2),
          Text(
            ticket.description,
            style: AppTypography.caption,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
          ),
          if (meta.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Text(meta.join(' · '), style: AppTypography.caption.copyWith(color: AppColors.grey400)),
          ],
          if (ticket.reply != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: const BoxDecoration(
                color: AppColors.orangeSoft,
                borderRadius: AppRadius.smAll,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    'Reply from manager',
                    style: AppTypography.caption.copyWith(
                      color: AppColors.orange,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(ticket.reply!, style: AppTypography.body),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _TicketSheet extends ConsumerStatefulWidget {
  const _TicketSheet({required this.initialCategory});

  final SupportCategory initialCategory;

  @override
  ConsumerState<_TicketSheet> createState() => _TicketSheetState();
}

class _TicketSheetState extends ConsumerState<_TicketSheet> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _subject = TextEditingController();
  final TextEditingController _description = TextEditingController();
  late SupportCategory _category;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _category = widget.initialCategory;
  }

  @override
  void dispose() {
    _subject.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await ref.read(supportControllerProvider.notifier).submitTicket(
            category: _category,
            subject: _subject.text.trim(),
            description: _description.text.trim(),
          );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on AppException catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = err.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'Could not submit your ticket. Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      key: const ValueKey('ticket-sheet'),
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.xl,
          AppSpacing.lg,
          AppSpacing.xl,
          AppSpacing.xl,
        ),
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: const BoxDecoration(
                    color: AppColors.border,
                    borderRadius: AppRadius.pillAll,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              const Text('Report an issue', style: AppTypography.section),
              const SizedBox(height: 2),
              const Text(
                'Tell us what happened and a manager will reply in Support history.',
                style: AppTypography.caption,
              ),
              const SizedBox(height: AppSpacing.lg),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: <Widget>[
                  for (final SupportCategory category in SupportCategory.values)
                    ChoiceChip(
                      key: ValueKey('ticket-category-${category.code}'),
                      label: Text(
                        category.label,
                        style: AppTypography.caption.copyWith(
                          fontWeight: FontWeight.w600,
                          color: _category == category ? AppColors.white : AppColors.darkGrey,
                        ),
                      ),
                      selected: _category == category,
                      onSelected: _submitting
                          ? null
                          : (_) => setState(() => _category = category),
                      selectedColor: AppColors.orange,
                      backgroundColor: AppColors.lightGrey,
                      showCheckmark: false,
                      side: BorderSide(
                        color: _category == category ? AppColors.orange : AppColors.border,
                      ),
                      shape: const RoundedRectangleBorder(borderRadius: AppRadius.pillAll),
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.lg),
              AppTextField(
                key: const ValueKey('ticket-subject'),
                label: 'Subject',
                hint: 'Short summary of the issue',
                controller: _subject,
                textCapitalization: TextCapitalization.sentences,
                maxLength: 150,
                validator: (String? value) {
                  final String text = (value ?? '').trim();
                  if (text.length < 3) return 'Enter a subject of at least 3 characters';
                  return null;
                },
              ),
              const SizedBox(height: AppSpacing.lg),
              AppTextField(
                key: const ValueKey('ticket-description'),
                label: 'Description',
                hint: 'What happened? Include order or delivery details if relevant.',
                controller: _description,
                textCapitalization: TextCapitalization.sentences,
                maxLines: 4,
                maxLength: 2000,
                validator: (String? value) {
                  final String text = (value ?? '').trim();
                  if (text.length < 5) return 'Describe the issue in at least 5 characters';
                  return null;
                },
              ),
              if (_error != null) ...<Widget>[
                const SizedBox(height: AppSpacing.sm),
                Text(_error!, style: AppTypography.caption.copyWith(color: AppColors.error)),
              ],
              const SizedBox(height: AppSpacing.lg),
              Row(
                children: <Widget>[
                  Expanded(
                    child: AppButton(
                      key: const ValueKey('ticket-cancel'),
                      label: 'Cancel',
                      variant: AppButtonVariant.secondary,
                      onPressed: _submitting ? null : () => Navigator.of(context).pop(false),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: AppButton(
                      key: const ValueKey('ticket-submit'),
                      label: 'Submit ticket',
                      icon: Icons.send_rounded,
                      isLoading: _submitting,
                      onPressed: _submit,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
          ),
        ),
      ),
    );
  }
}
