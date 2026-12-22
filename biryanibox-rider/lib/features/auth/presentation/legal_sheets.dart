import 'package:material_ui/material_ui.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';

enum LegalDocument { terms, privacy }

Future<void> showLegalSheet(BuildContext context, LegalDocument document) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (BuildContext context) => _LegalSheet(document: document),
  );
}

class _LegalSheet extends StatelessWidget {
  const _LegalSheet({required this.document});

  final LegalDocument document;

  @override
  Widget build(BuildContext context) {
    final bool isTerms = document == LegalDocument.terms;
    final String title = isTerms ? 'Terms & Conditions' : 'Privacy Policy';
    final List<(String, String)> sections = isTerms ? _termsSections : _privacySections;

    return SafeArea(
      top: false,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.sm, AppSpacing.xl, AppSpacing.xxl),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(title, style: AppTypography.section),
              const SizedBox(height: AppSpacing.xs),
              Text('BiryaniBox Rider · app version 1.0', style: AppTypography.caption),
              const SizedBox(height: AppSpacing.lg),
              for (final (String heading, String body) in sections) ...<Widget>[
                Text(heading, style: AppTypography.bodyStrong),
                const SizedBox(height: AppSpacing.xs),
                Text(body, style: AppTypography.body.copyWith(color: AppColors.darkGrey)),
                const SizedBox(height: AppSpacing.lg),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

const List<(String, String)> _termsSections = <(String, String)>[
  (
    'Using the rider app',
    'BiryaniBox Rider is provided to registered delivery partners of BiryaniBox so they can receive, accept and complete delivery requests placed with the outlet.',
  ),
  (
    'Account approval',
    'New registrations are reviewed by the BiryaniBox owner. You can sign in only after your profile and documents are approved, and you must keep your vehicle, licence and payout details accurate and up to date.',
  ),
  (
    'Deliveries and OTPs',
    'Pickup and delivery codes are shared only with the assigned rider. Never reveal a customer\'s code, address or phone number to anyone else, and never mark a delivery complete before the order is handed over.',
  ),
  (
    'Earnings and payouts',
    'Delivery fees, incentives and any cash collected are recorded against your account. Payouts are sent to the bank or UPI details you provide; incorrect details may delay payment.',
  ),
  (
    'Fair use',
    'Do not share your login, tamper with location or proofs of delivery, or accept orders you cannot complete. Accounts that break these rules may be suspended.',
  ),
  (
    'Contact',
    'Questions about these terms can be raised with the BiryaniBox outlet you deliver for.',
  ),
];

const List<(String, String)> _privacySections = <(String, String)>[
  (
    'What we collect',
    'Your name, mobile number, email address, profile photo, vehicle details, driving licence, ID proof, bank or UPI details, and — only while you are on duty — your device location.',
  ),
  (
    'Why we use it',
    'To verify your identity, assign nearby deliveries, share live tracking with the customer and outlet, calculate earnings and payouts, and send delivery notifications.',
  ),
  (
    'Who can see it',
    'The outlet owner and managers can see your profile and documents for approval and operations. Customers see only your first name and live location while you are delivering their order.',
  ),
  (
    'Storage and security',
    'Documents are kept in an object store with unguessable links and your session token is stored in the device keystore. Records are kept only as long as needed for operations and tax rules.',
  ),
  (
    'Your choices',
    'You can ask the outlet to correct or delete your profile details, or stop using the app at any time. Signing out removes the session from this device.',
  ),
];
