import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/section_header.dart';
import '../data/auth_repository.dart';
import 'widgets/auth_message_banner.dart';
import 'widgets/registration_uploads.dart';

/// Multi-step rider registration: Personal → Vehicle → Bank.
/// Submits to `POST /api/riders/register`; the account stays pending until the
/// owner approves it in the ERP.
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  static const int _stepCount = 3;
  static const List<String> _stepLabels = <String>['Personal', 'Vehicle', 'Bank'];

  int _step = 0;
  bool _submitting = false;
  String? _submitError;

  final GlobalKey<FormState> _personalFormKey = GlobalKey<FormState>();
  final GlobalKey<FormState> _vehicleFormKey = GlobalKey<FormState>();
  final GlobalKey<FormState> _bankFormKey = GlobalKey<FormState>();

  // Step 1 — personal
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final TextEditingController _dobController = TextEditingController();
  final TextEditingController _addressController = TextEditingController();
  bool _obscurePassword = true;
  DateTime? _dob;
  String? _profilePhotoUrl;

  // Step 2 — vehicle & documents
  String? _vehicleType;
  final TextEditingController _vehicleRegController = TextEditingController();
  final TextEditingController _vehicleModelController = TextEditingController();
  final TextEditingController _licenceNumberController = TextEditingController();
  final TextEditingController _licenceExpiryController = TextEditingController();
  DateTime? _licenceExpiry;
  String? _licenceDocUrl;
  String? _idDocUrl;
  String? _rcDocUrl;

  // Step 3 — bank
  final TextEditingController _accountHolderController = TextEditingController();
  final TextEditingController _bankNameController = TextEditingController();
  final TextEditingController _accountNumberController = TextEditingController();
  final TextEditingController _ifscController = TextEditingController();
  final TextEditingController _upiController = TextEditingController();

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _dobController.dispose();
    _addressController.dispose();
    _vehicleRegController.dispose();
    _vehicleModelController.dispose();
    _licenceNumberController.dispose();
    _licenceExpiryController.dispose();
    _accountHolderController.dispose();
    _bankNameController.dispose();
    _accountNumberController.dispose();
    _ifscController.dispose();
    _upiController.dispose();
    super.dispose();
  }

  // ── Navigation ──────────────────────────────────────────────────────────────

  GlobalKey<FormState> get _currentFormKey => switch (_step) {
        0 => _personalFormKey,
        1 => _vehicleFormKey,
        _ => _bankFormKey,
      };

  void _back() {
    FocusScope.of(context).unfocus();
    if (_submitting) return;
    if (_step > 0) {
      setState(() {
        _step -= 1;
        _submitError = null;
      });
      return;
    }
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(AppRoutes.login);
    }
  }

  void _next() {
    FocusScope.of(context).unfocus();
    if (!(_currentFormKey.currentState?.validate() ?? false)) return;
    if (_step < _stepCount - 1) {
      setState(() {
        _step += 1;
        _submitError = null;
      });
      return;
    }
    _submit();
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _submitError = null;
    });
    try {
      await ref.read(authRepositoryProvider).register(_buildPayload());
      if (!mounted) return;
      context.go(AppRoutes.pendingApproval, extra: _emailController.text.trim().toLowerCase());
    } on AppException catch (err) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitError = err.message;
        // "Email already registered" belongs to the first step's fields.
        if (err.code == 'conflict') _step = 0;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitError = 'Something went wrong. Please try again.';
      });
    }
  }

  Map<String, dynamic> _buildPayload() {
    final Map<String, dynamic> payload = <String, dynamic>{
      'name': _nameController.text.trim(),
      'email': _emailController.text.trim().toLowerCase(),
      'phone': _phoneController.text.trim(),
      'password': _passwordController.text,
      'vehicle_type': _vehicleType ?? '',
      'vehicle_registration_number': _cleanCode(_vehicleRegController.text),
      'licence_number': _cleanCode(_licenceNumberController.text),
    };

    void putIfPresent(String key, String value) {
      final String trimmed = value.trim();
      if (trimmed.isNotEmpty) payload[key] = trimmed;
    }

    if (_dob != null) payload['dob'] = _isoDate(_dob!);
    putIfPresent('address', _addressController.text);
    putIfPresent('profile_photo_url', _profilePhotoUrl ?? '');
    putIfPresent('vehicle_model', _vehicleModelController.text);
    if (_licenceExpiry != null) payload['licence_expiry'] = _isoDate(_licenceExpiry!);
    putIfPresent('licence_document_url', _licenceDocUrl ?? '');
    putIfPresent('id_document_url', _idDocUrl ?? '');
    putIfPresent('rc_document_url', _rcDocUrl ?? '');
    putIfPresent('bank_account_holder', _accountHolderController.text);
    putIfPresent('bank_name', _bankNameController.text);
    putIfPresent('bank_account', _accountNumberController.text);
    putIfPresent('ifsc_code', _ifscController.text.toUpperCase());
    putIfPresent('upi_id', _upiController.text);
    return payload;
  }

  // ── Pickers ─────────────────────────────────────────────────────────────────

  Future<void> _pickDob() async {
    final DateTime now = DateTime.now();
    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: _dob ?? DateTime(now.year - 21, now.month, now.day),
      firstDate: DateTime(1940),
      lastDate: DateTime(now.year - 16, now.month, now.day),
      helpText: 'Select date of birth',
    );
    if (picked == null || !mounted) return;
    setState(() {
      _dob = picked;
      _dobController.text = DateFormat('dd MMM yyyy').format(picked);
    });
  }

  Future<void> _pickLicenceExpiry() async {
    final DateTime now = DateTime.now();
    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: _licenceExpiry ?? DateTime(now.year + 1, now.month, now.day),
      firstDate: DateTime(now.year, now.month, now.day + 1),
      lastDate: DateTime(now.year + 30, now.month, now.day),
      helpText: 'Select licence expiry date',
    );
    if (picked == null || !mounted) return;
    setState(() {
      _licenceExpiry = picked;
      _licenceExpiryController.text = DateFormat('dd MMM yyyy').format(picked);
    });
  }

  // ── Validators ──────────────────────────────────────────────────────────────

  static String _cleanCode(String raw) => raw.trim().toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');

  static String? _validateName(String? value) {
    final String text = value?.trim() ?? '';
    if (text.isEmpty) return 'Full name is required';
    if (text.length < 3) return 'Enter your full name';
    return null;
  }

  static String? _validatePassword(String? value) {
    if (value == null || value.isEmpty) return 'Password is required';
    if (value.length < 6) return 'Password must be at least 6 characters';
    return null;
  }

  static String? _validateVehicleReg(String? value) {
    final String code = _cleanCode(value ?? '');
    if (code.isEmpty) return 'Vehicle registration number is required';
    if (!RegExp(r'^[A-Z0-9]{6,15}$').hasMatch(code)) {
      return 'Enter a valid registration number (e.g. TS09AB1234)';
    }
    return null;
  }

  static String? _validateLicenceNumber(String? value) {
    final String code = _cleanCode(value ?? '');
    if (code.isEmpty) return 'Driving licence number is required';
    if (!RegExp(r'^[A-Z0-9]{5,20}$').hasMatch(code)) {
      return 'Enter a valid driving licence number';
    }
    return null;
  }

  static String? _validateIfsc(String? value) {
    final String code = (value ?? '').trim().toUpperCase();
    if (code.isEmpty) return null;
    if (!RegExp(r'^[A-Z]{4}0[A-Z0-9]{6}$').hasMatch(code)) {
      return 'Enter a valid IFSC code (e.g. HDFC0001234)';
    }
    return null;
  }

  static String? _validateAccountNumber(String? value) {
    final String digits = (value ?? '').trim();
    if (digits.isEmpty) return null;
    if (!RegExp(r'^\d{8,18}$').hasMatch(digits)) {
      return 'Enter a valid account number (8–18 digits)';
    }
    return null;
  }

  static String? _validateUpi(String? value) {
    final String upi = (value ?? '').trim();
    if (upi.isEmpty) return null;
    if (!RegExp(r'^[\w.\-]{2,}@[A-Za-z]{2,}$').hasMatch(upi)) {
      return 'Enter a valid UPI ID (e.g. name@bank)';
    }
    return null;
  }

  // ── Build ───────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Rider registration'),
        leading: IconButton(
          tooltip: _step > 0 ? 'Previous step' : 'Back to sign in',
          icon: const Icon(Icons.arrow_back_rounded),
          onPressed: _submitting ? null : _back,
        ),
      ),
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.lg, AppSpacing.sm, AppSpacing.lg, 0),
              child: _buildStepIndicator(),
            ),
            Expanded(
              child: Form(
                key: _currentFormKey,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.lg,
                    AppSpacing.xl,
                    AppSpacing.lg,
                    AppSpacing.xxl,
                  ),
                  children: <Widget>[
                    Text(_stepTitle, style: AppTypography.section),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      _stepSubtitle,
                      style: AppTypography.body.copyWith(color: AppColors.darkGrey),
                    ),
                    const SizedBox(height: AppSpacing.xl),
                    if (_submitError != null) ...<Widget>[
                      AuthMessageBanner(message: _submitError!),
                      const SizedBox(height: AppSpacing.lg),
                    ],
                    ...switch (_step) {
                      0 => _buildPersonalStep(),
                      1 => _buildVehicleStep(),
                      _ => _buildBankStep(),
                    },
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.sm,
            AppSpacing.lg,
            AppSpacing.lg,
          ),
          child: Row(
            children: <Widget>[
              if (_step > 0) ...<Widget>[
                Expanded(
                  child: AppButton(
                    label: 'Back',
                    variant: AppButtonVariant.secondary,
                    onPressed: _submitting ? null : _back,
                  ),
                ),
                const SizedBox(width: AppSpacing.md),
              ],
              Expanded(
                flex: 2,
                child: AppButton(
                  label: _step == _stepCount - 1 ? 'Submit application' : 'Continue',
                  icon: _step == _stepCount - 1 ? Icons.check_rounded : Icons.arrow_forward_rounded,
                  isLoading: _submitting,
                  onPressed: _next,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String get _stepTitle => switch (_step) {
        0 => 'Personal details',
        1 => 'Vehicle & documents',
        _ => 'Bank details',
      };

  String get _stepSubtitle => switch (_step) {
        0 => 'Tell us who you are. Fields marked * are required.',
        1 => 'Your vehicle, driving licence and document photos.',
        _ => 'Optional — add payout details now or share them after approval.',
      };

  Widget _buildStepIndicator() {
    return Row(
      children: List<Widget>.generate(_stepCount, (int index) {
        final bool active = index <= _step;
        return Expanded(
          child: Padding(
            padding: EdgeInsets.only(right: index == _stepCount - 1 ? 0 : AppSpacing.sm),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  height: 4,
                  decoration: BoxDecoration(
                    color: active ? AppColors.orange : AppColors.border,
                    borderRadius: AppRadius.pillAll,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  '${index + 1}. ${_stepLabels[index]}',
                  style: AppTypography.caption.copyWith(
                    color: active ? AppColors.orange : AppColors.darkGrey,
                    fontWeight: active ? FontWeight.w600 : FontWeight.w400,
                  ),
                ),
              ],
            ),
          ),
        );
      }),
    );
  }

  List<Widget> _buildPersonalStep() {
    return <Widget>[
      ProfilePhotoPicker(onUploaded: (String? url) => _profilePhotoUrl = url),
      const SizedBox(height: AppSpacing.xl),
      AppTextField(
        label: 'Full name *',
        hint: 'As on your driving licence',
        controller: _nameController,
        keyboardType: TextInputType.name,
        textInputAction: TextInputAction.next,
        textCapitalization: TextCapitalization.words,
        prefixIcon: const Icon(Icons.person_outline_rounded),
        validator: _validateName,
        autofillHints: const <String>[AutofillHints.name],
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Mobile number *',
        hint: '98765 43210',
        prefixText: '+91 ',
        controller: _phoneController,
        keyboardType: TextInputType.phone,
        textInputAction: TextInputAction.next,
        validator: Validators.phone,
        autofillHints: const <String>[AutofillHints.telephoneNumber],
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Email address *',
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
        label: 'Password *',
        hint: 'At least 6 characters',
        controller: _passwordController,
        obscureText: _obscurePassword,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.lock_outline_rounded),
        suffixIcon: IconButton(
          tooltip: _obscurePassword ? 'Show password' : 'Hide password',
          onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
          icon: Icon(
            _obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined,
          ),
        ),
        validator: _validatePassword,
        autofillHints: const <String>[AutofillHints.newPassword],
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Date of birth (optional)',
        hint: 'DD MMM YYYY',
        controller: _dobController,
        readOnly: true,
        onTap: _pickDob,
        prefixIcon: const Icon(Icons.cake_outlined),
        suffixIcon: const Icon(Icons.calendar_today_outlined, size: 20),
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Residential address (optional)',
        hint: 'House no., street, area, city',
        controller: _addressController,
        keyboardType: TextInputType.streetAddress,
        textCapitalization: TextCapitalization.sentences,
        maxLines: 2,
        prefixIcon: const Icon(Icons.home_outlined),
        autofillHints: const <String>[AutofillHints.fullStreetAddress],
      ),
    ];
  }

  List<Widget> _buildVehicleStep() {
    return <Widget>[
      _VehicleTypeField(
        value: _vehicleType,
        onChanged: (String? value) => setState(() => _vehicleType = value),
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Vehicle registration number *',
        hint: 'TS09AB1234',
        controller: _vehicleRegController,
        textCapitalization: TextCapitalization.characters,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.pin_outlined),
        validator: _validateVehicleReg,
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Vehicle model (optional)',
        hint: 'Honda Activa',
        controller: _vehicleModelController,
        textCapitalization: TextCapitalization.words,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.two_wheeler_rounded),
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Driving licence number *',
        hint: 'TS0520210012345',
        controller: _licenceNumberController,
        textCapitalization: TextCapitalization.characters,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.badge_outlined),
        validator: _validateLicenceNumber,
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Licence expiry (optional)',
        hint: 'DD MMM YYYY',
        controller: _licenceExpiryController,
        readOnly: true,
        onTap: _pickLicenceExpiry,
        prefixIcon: const Icon(Icons.event_available_outlined),
        suffixIcon: const Icon(Icons.calendar_today_outlined, size: 20),
      ),
      const SizedBox(height: AppSpacing.xl),
      const SectionHeader(title: 'Documents (optional)'),
      const SizedBox(height: AppSpacing.sm),
      DocumentUploadTile(
        title: 'Driving licence',
        kind: 'licence',
        icon: Icons.badge_outlined,
        onUploaded: (String? url) => _licenceDocUrl = url,
      ),
      const SizedBox(height: AppSpacing.md),
      DocumentUploadTile(
        title: 'ID proof (Aadhaar / PAN)',
        kind: 'id',
        icon: Icons.fingerprint_rounded,
        onUploaded: (String? url) => _idDocUrl = url,
      ),
      const SizedBox(height: AppSpacing.md),
      DocumentUploadTile(
        title: 'Vehicle RC',
        kind: 'rc',
        icon: Icons.description_outlined,
        onUploaded: (String? url) => _rcDocUrl = url,
      ),
    ];
  }

  List<Widget> _buildBankStep() {
    return <Widget>[
      AppTextField(
        label: 'Account holder name (optional)',
        hint: 'As on your bank account',
        controller: _accountHolderController,
        textCapitalization: TextCapitalization.words,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.person_pin_outlined),
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Bank name (optional)',
        hint: 'State Bank of India',
        controller: _bankNameController,
        textCapitalization: TextCapitalization.words,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.account_balance_outlined),
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'Account number (optional)',
        hint: '8–18 digits',
        controller: _accountNumberController,
        keyboardType: TextInputType.number,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.numbers_rounded),
        validator: _validateAccountNumber,
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'IFSC code (optional)',
        hint: 'HDFC0001234',
        controller: _ifscController,
        textCapitalization: TextCapitalization.characters,
        textInputAction: TextInputAction.next,
        prefixIcon: const Icon(Icons.account_balance_wallet_outlined),
        validator: _validateIfsc,
      ),
      const SizedBox(height: AppSpacing.lg),
      AppTextField(
        label: 'UPI ID (optional)',
        hint: 'name@bank',
        controller: _upiController,
        keyboardType: TextInputType.emailAddress,
        textInputAction: TextInputAction.done,
        prefixIcon: const Icon(Icons.qr_code_rounded),
        validator: _validateUpi,
      ),
      const SizedBox(height: AppSpacing.lg),
      Text(
        'Your details are reviewed by the BiryaniBox owner before your account is activated.',
        style: AppTypography.caption,
      ),
    ];
  }
}

String _isoDate(DateTime date) {
  return '${date.year.toString().padLeft(4, '0')}-'
      '${date.month.toString().padLeft(2, '0')}-'
      '${date.day.toString().padLeft(2, '0')}';
}

class _VehicleTypeField extends StatelessWidget {
  const _VehicleTypeField({required this.value, required this.onChanged});

  final String? value;
  final ValueChanged<String?> onChanged;

  static const List<String> options = <String>[
    'Bike',
    'Scooter',
    'Electric scooter',
    'Bicycle',
    'Car',
    'Other',
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text('Vehicle type *', style: AppTypography.bodyStrong),
        const SizedBox(height: AppSpacing.sm),
        DropdownButtonFormField<String>(
          initialValue: value,
          isExpanded: true,
          hint: const Text('Select vehicle type'),
          icon: const Icon(Icons.expand_more_rounded),
          style: AppTypography.bodyLarge,
          items: options
              .map(
                (String option) => DropdownMenuItem<String>(
                  value: option,
                  child: Text(option),
                ),
              )
              .toList(),
          onChanged: onChanged,
          validator: (String? selected) =>
              (selected == null || selected.isEmpty) ? 'Vehicle type is required' : null,
        ),
      ],
    );
  }
}
