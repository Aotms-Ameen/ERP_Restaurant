import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_text_field.dart';
import '../application/auth_controller.dart';
import '../data/auth_repository.dart';
import 'legal_sheets.dart';
import 'widgets/auth_message_banner.dart';

/// Email + password sign-in for approved riders. The backend locks the account
/// until the owner approves a registration; that 403 message is shown inline.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  bool _obscurePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;

    final bool signedIn = await ref.read(authControllerProvider.notifier).login(
          email: _emailController.text.trim(),
          password: _passwordController.text,
        );
    if (signedIn && mounted) {
      context.go(AppRoutes.home);
    }
  }

  Future<void> _openForgotPassword() async {
    final TextEditingController emailController =
        TextEditingController(text: _emailController.text.trim());
    await showDialog<void>(
      context: context,
      builder: (BuildContext context) => _ForgotPasswordDialog(controller: emailController),
    );
    emailController.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AuthState auth = ref.watch(authControllerProvider);

    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.xxxl,
            AppSpacing.lg,
            AppSpacing.xxl,
          ),
          children: <Widget>[
            Align(
              alignment: Alignment.centerLeft,
              child: Container(
                height: 64,
                width: 64,
                decoration: BoxDecoration(
                  color: AppColors.orange,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: const Icon(
                  Icons.delivery_dining_rounded,
                  color: AppColors.white,
                  size: 34,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            Text('Welcome back', style: AppTypography.heading),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'Sign in with your BiryaniBox rider account to start receiving delivery requests.',
              style: AppTypography.body.copyWith(color: AppColors.darkGrey),
            ),
            const SizedBox(height: AppSpacing.xxl),
            Form(
              key: _formKey,
              child: Column(
                children: <Widget>[
                  AppTextField(
                    label: 'Email address',
                    hint: 'you@example.com',
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    prefixIcon: const Icon(Icons.mail_outline_rounded),
                    validator: Validators.email,
                    autofillHints: const <String>[AutofillHints.email],
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  AppTextField(
                    label: 'Password',
                    hint: 'Your password',
                    controller: _passwordController,
                    obscureText: _obscurePassword,
                    textInputAction: TextInputAction.done,
                    prefixIcon: const Icon(Icons.lock_outline_rounded),
                    suffixIcon: IconButton(
                      tooltip: _obscurePassword ? 'Show password' : 'Hide password',
                      onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                      icon: Icon(
                        _obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                      ),
                    ),
                    validator: (String? value) {
                      if (value == null || value.isEmpty) return 'Password is required';
                      if (value.length < 6) return 'Password must be at least 6 characters';
                      return null;
                    },
                    autofillHints: const <String>[AutofillHints.password],
                  ),
                ],
              ),
            ),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: auth.isSubmitting ? null : _openForgotPassword,
                child: const Text('Forgot password?'),
              ),
            ),
            if (auth.error != null) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              AuthMessageBanner(
                message: auth.error!,
                tone: auth.errorCode == 'pending_approval' ? BannerTone.warning : BannerTone.error,
              ),
              const SizedBox(height: AppSpacing.lg),
            ] else
              const SizedBox(height: AppSpacing.sm),
            AppButton(
              label: 'Sign in',
              icon: Icons.login_rounded,
              isLoading: auth.isSubmitting,
              onPressed: _submit,
            ),
            const SizedBox(height: AppSpacing.xl),
            Row(
              children: <Widget>[
                const Expanded(child: Divider()),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
                  child: Text('New to BiryaniBox?', style: AppTypography.caption),
                ),
                const Expanded(child: Divider()),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),
            AppButton(
              label: 'Create rider account',
              variant: AppButtonVariant.secondary,
              icon: Icons.person_add_alt_1_outlined,
              onPressed: auth.isSubmitting ? null : () => context.push(AppRoutes.register),
            ),
            const SizedBox(height: AppSpacing.xxl),
            const _LegalNotice(),
          ],
        ),
      ),
    );
  }
}

class _LegalNotice extends StatelessWidget {
  const _LegalNotice();

  @override
  Widget build(BuildContext context) {
    return Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 2,
      runSpacing: 2,
      children: <Widget>[
        Text('By continuing you agree to our', style: AppTypography.caption),
        _InlineLink(
          label: 'Terms & Conditions',
          onTap: () => showLegalSheet(context, LegalDocument.terms),
        ),
        Text('and', style: AppTypography.caption),
        _InlineLink(
          label: 'Privacy Policy',
          onTap: () => showLegalSheet(context, LegalDocument.privacy),
        ),
      ],
    );
  }
}

class _InlineLink extends StatelessWidget {
  const _InlineLink({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: AppRadius.smAll,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
        child: Text(
          label,
          style: AppTypography.caption.copyWith(
            color: AppColors.orange,
            fontWeight: FontWeight.w600,
            decoration: TextDecoration.underline,
            decorationColor: AppColors.orange,
          ),
        ),
      ),
    );
  }
}

class _ForgotPasswordDialog extends ConsumerStatefulWidget {
  const _ForgotPasswordDialog({required this.controller});

  final TextEditingController controller;

  @override
  ConsumerState<_ForgotPasswordDialog> createState() => _ForgotPasswordDialogState();
}

class _ForgotPasswordDialogState extends ConsumerState<_ForgotPasswordDialog> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  bool _sending = false;
  String? _error;

  Future<void> _send() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(authRepositoryProvider).forgotPassword(widget.controller.text.trim());
      if (!mounted) return;
      Navigator.of(context).pop();
      messenger.showSnackBar(
        const SnackBar(content: Text('Password reset link sent to your email.')),
      );
    } on AppException catch (err) {
      if (!mounted) return;
      setState(() {
        _sending = false;
        _error = err.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Reset password'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            'We will email you a link to choose a new password. The link expires in 10 minutes.',
            style: AppTypography.body.copyWith(color: AppColors.darkGrey),
          ),
          const SizedBox(height: AppSpacing.lg),
          Form(
            key: _formKey,
            child: AppTextField(
              label: 'Email address',
              hint: 'you@example.com',
              controller: widget.controller,
              keyboardType: TextInputType.emailAddress,
              validator: Validators.email,
            ),
          ),
          if (_error != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Text(_error!, style: AppTypography.caption.copyWith(color: AppColors.error)),
          ],
        ],
      ),
      actions: <Widget>[
        TextButton(
          onPressed: _sending ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: _sending ? null : _send,
          child: _sending
              ? const SizedBox(
                  height: 16,
                  width: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text('Send link'),
        ),
      ],
    );
  }
}
