/// App-wide constants.
abstract final class AppConstants {
  static const String appName = 'BiryaniBox Rider';
  static const String appTagline = 'Deliver happiness, one order at a time.';
  static const String appVersion = '1.0.0';

  /// Existing ERP backend. Override per build with
  /// `--dart-define=API_BASE_URL=https://your-host/api`.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://restaurent.aotms.com/api',
  );

  static const String defaultCountryCode = '+91';
  static const String currencySymbol = '₹';
}
