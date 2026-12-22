/// Rider session model shaped like the payloads of `POST /api/auth/login` and
/// `GET /api/riders/me`.
class RiderUser {
  const RiderUser({
    required this.id,
    required this.name,
    this.email,
    this.phone,
    this.role = 'delivery',
    this.status,
    this.avatarUrl,
    this.vehicleType,
    this.profile,
  });

  final String id;
  final String name;
  final String? email;
  final String? phone;
  final String role;
  final String? status;
  final String? avatarUrl;
  final String? vehicleType;
  final RiderProfile? profile;

  /// Two-letter avatar label ("Ravi Kumar" → "RK").
  String get initials {
    final List<String> parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((String part) => part.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'R';
    if (parts.length == 1) return parts.first[0].toUpperCase();
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  factory RiderUser.fromJson(Map<String, dynamic> json) {
    final Object? profileJson = json['rider_profile'];
    return RiderUser(
      id: _asString(json['id']) ?? '',
      name: _asString(json['name']) ?? 'Rider',
      email: _asString(json['email']),
      phone: _asString(json['phone']),
      role: _asString(json['role']) ?? 'delivery',
      status: _asString(json['status']),
      avatarUrl: _asString(json['avatar_url']),
      vehicleType: _asString(json['vehicle_type']),
      profile: profileJson is Map
          ? RiderProfile.fromJson(profileJson.map((Object? k, Object? v) => MapEntry(k.toString(), v)))
          : null,
    );
  }
}

/// Vehicle, KYC and payout details attached to a rider account.
class RiderProfile {
  const RiderProfile({
    this.vehicleType,
    this.vehicleRegistrationNumber,
    this.vehicleModel,
    this.licenceNumber,
    this.bankName,
    this.bankAccountHolder,
    this.bankAccount,
    this.ifscCode,
    this.upiId,
    this.profilePhotoUrl,
    this.licenceDocumentUrl,
    this.idDocumentUrl,
    this.rcDocumentUrl,
  });

  final String? vehicleType;
  final String? vehicleRegistrationNumber;
  final String? vehicleModel;
  final String? licenceNumber;
  final String? bankName;
  final String? bankAccountHolder;
  final String? bankAccount;
  final String? ifscCode;
  final String? upiId;
  final String? profilePhotoUrl;
  final String? licenceDocumentUrl;
  final String? idDocumentUrl;
  final String? rcDocumentUrl;

  factory RiderProfile.fromJson(Map<String, dynamic> json) {
    return RiderProfile(
      vehicleType: _asString(json['vehicle_type']),
      vehicleRegistrationNumber: _asString(json['vehicle_registration_number']),
      vehicleModel: _asString(json['vehicle_model']),
      licenceNumber: _asString(json['licence_number']),
      bankName: _asString(json['bank_name']),
      bankAccountHolder: _asString(json['bank_account_holder']),
      bankAccount: _asString(json['bank_account']),
      ifscCode: _asString(json['ifsc_code']),
      upiId: _asString(json['upi_id']),
      profilePhotoUrl: _asString(json['profile_photo_url']),
      licenceDocumentUrl: _asString(json['licence_document_url']),
      idDocumentUrl: _asString(json['id_document_url']),
      rcDocumentUrl: _asString(json['rc_document_url']),
    );
  }
}

String? _asString(Object? value) {
  if (value == null) return null;
  final String text = value.toString().trim();
  return text.isEmpty ? null : text;
}
