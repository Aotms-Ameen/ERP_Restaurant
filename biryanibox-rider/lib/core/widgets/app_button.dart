import 'package:material_ui/material_ui.dart';
import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';
import '../theme/app_typography.dart';

enum AppButtonVariant { primary, secondary, ghost, danger }

/// Primary action button with the four rider-app variants.
/// Heights, radii and colours come from the shared theme.
class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.icon,
    this.isLoading = false,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final IconData? icon;
  final bool isLoading;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final bool disabled = onPressed == null || isLoading;
    final Color spinnerColor = switch (variant) {
      AppButtonVariant.primary || AppButtonVariant.danger => AppColors.white,
      AppButtonVariant.secondary || AppButtonVariant.ghost => AppColors.orange,
    };

    final Widget? leading = isLoading
        ? SizedBox(
            height: 18,
            width: 18,
            child: CircularProgressIndicator(strokeWidth: 2.2, color: spinnerColor),
          )
        : (icon == null ? null : Icon(icon, size: 20));

    final Widget content = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: <Widget>[
        if (leading != null) ...<Widget>[leading, const SizedBox(width: AppSpacing.sm)],
        Flexible(child: Text(label, overflow: TextOverflow.ellipsis)),
      ],
    );

    final TextStyle textStyle = AppTypography.button.copyWith(fontSize: 15);

    switch (variant) {
      case AppButtonVariant.primary:
        return FilledButton(
          onPressed: disabled ? null : onPressed,
          style: FilledButton.styleFrom(textStyle: textStyle),
          child: content,
        );
      case AppButtonVariant.secondary:
        return OutlinedButton(
          onPressed: disabled ? null : onPressed,
          style: OutlinedButton.styleFrom(textStyle: textStyle),
          child: content,
        );
      case AppButtonVariant.danger:
        return FilledButton(
          onPressed: disabled ? null : onPressed,
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.error,
            foregroundColor: AppColors.white,
            textStyle: textStyle,
          ),
          child: content,
        );
      case AppButtonVariant.ghost:
        return TextButton(
          onPressed: disabled ? null : onPressed,
          style: TextButton.styleFrom(
            foregroundColor: AppColors.orange,
            textStyle: AppTypography.buttonSmall.copyWith(fontSize: 15),
          ),
          child: content,
        );
    }
  }
}
