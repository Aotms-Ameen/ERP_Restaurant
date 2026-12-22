import 'package:material_ui/material_ui.dart';
import 'app_colors.dart';

/// Type scale from the design system (master prompt 2.3).
/// English uses Inter; Telugu glyphs fall back to Noto Sans Telugu.
abstract final class AppTypography {
  static const String fontFamily = 'Inter';
  static const List<String> fallback = <String>['NotoSansTelugu'];

  /// 24 px â€” main screen heading.
  static const TextStyle heading = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 24,
    fontWeight: FontWeight.w700,
    height: 1.25,
    color: AppColors.black,
  );

  /// 18 px â€” section heading.
  static const TextStyle section = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 18,
    fontWeight: FontWeight.w600,
    height: 1.3,
    color: AppColors.black,
  );

  /// 16 px â€” subheading.
  static const TextStyle subheading = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 16,
    fontWeight: FontWeight.w600,
    height: 1.3,
    color: AppColors.black,
  );

  /// 16 px â€” large body text.
  static const TextStyle bodyLarge = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 16,
    fontWeight: FontWeight.w400,
    height: 1.45,
    color: AppColors.black,
  );

  /// 14 px â€” default body text.
  static const TextStyle body = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 14,
    fontWeight: FontWeight.w400,
    height: 1.45,
    color: AppColors.black,
  );

  /// 14 px â€” medium weight for labels and emphasised body text.
  static const TextStyle bodyStrong = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 14,
    fontWeight: FontWeight.w500,
    height: 1.35,
    color: AppColors.black,
  );

  /// 12 px â€” captions and helper text.
  static const TextStyle caption = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 12,
    fontWeight: FontWeight.w400,
    height: 1.35,
    color: AppColors.darkGrey,
  );

  /// 16 px â€” primary button text.
  static const TextStyle button = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 16,
    fontWeight: FontWeight.w600,
    height: 1.2,
    letterSpacing: 0.1,
  );

  /// 14 px â€” compact button and inline action text.
  static const TextStyle buttonSmall = TextStyle(
    fontFamily: fontFamily,
    fontFamilyFallback: fallback,
    fontSize: 14,
    fontWeight: FontWeight.w600,
    height: 1.2,
    letterSpacing: 0.1,
  );

  static const TextTheme textTheme = TextTheme(
    headlineMedium: heading,
    titleLarge: section,
    titleMedium: subheading,
    titleSmall: bodyStrong,
    bodyLarge: bodyLarge,
    bodyMedium: body,
    bodySmall: caption,
    labelLarge: button,
    labelMedium: buttonSmall,
    labelSmall: caption,
  );
}
