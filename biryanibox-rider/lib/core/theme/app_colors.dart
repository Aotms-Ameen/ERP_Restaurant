import 'package:material_ui/material_ui.dart';

/// Brand colour palette from the rider app design system (master prompt 2.1).
abstract final class AppColors {
  static const Color white = Color(0xFFFFFFFF);
  static const Color orange = Color(0xFFFF7900);
  static const Color black = Color(0xFF171717);

  static const Color lightGrey = Color(0xFFF5F5F5);
  static const Color darkGrey = Color(0xFF404040);
  static const Color success = Color(0xFF16A34A);
  static const Color error = Color(0xFFDC2626);
  static const Color warning = Color(0xFFF59E0B);
  static const Color border = Color(0xFFE5E5E5);

  // Supporting tones derived from the palette for secondary text, disabled
  // controls and soft status backgrounds.
  static const Color grey400 = Color(0xFFA3A3A3);
  static const Color orangeSoft = Color(0xFFFFF3E6);
  static const Color successSoft = Color(0xFFEAF7EE);
  static const Color errorSoft = Color(0xFFFDECEC);
  static const Color warningSoft = Color(0xFFFEF5E7);
}
