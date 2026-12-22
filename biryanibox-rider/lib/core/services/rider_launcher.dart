import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

/// External app hand-offs used on the pickup screen (navigation + call).
/// Abstracted so widget tests can record calls without platform channels.
abstract class RiderLauncher {
  Future<bool> openDirections({required String address, double? lat, double? lng});
  Future<bool> call(String phone);
}

class UrlRiderLauncher implements RiderLauncher {
  const UrlRiderLauncher();

  @override
  Future<bool> openDirections({required String address, double? lat, double? lng}) async {
    final bool hasCoords = lat != null && lng != null;
    final String destination = hasCoords ? '$lat,$lng' : Uri.encodeComponent(address.trim());
    if (destination.isEmpty) return false;
    final Uri uri = Uri.parse('https://www.google.com/maps/dir/?api=1&destination=$destination');
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Future<bool> call(String phone) async {
    final String cleaned = phone.replaceAll(RegExp(r'[^\d+]'), '');
    if (cleaned.isEmpty) return false;
    return launchUrl(Uri.parse('tel:$cleaned'));
  }
}

final riderLauncherProvider = Provider<RiderLauncher>((Ref ref) {
  return const UrlRiderLauncher();
});
