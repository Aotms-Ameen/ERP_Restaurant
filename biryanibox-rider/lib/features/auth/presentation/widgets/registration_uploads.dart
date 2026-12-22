import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import '../../../../core/exceptions/app_exception.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_card.dart';
import '../../data/auth_repository.dart';

/// Lets the rider take a photo or pick one from the gallery. Returns null when
/// the sheet or the picker is dismissed.
Future<XFile?> pickRiderImage(BuildContext context) async {
  final ImageSource? source = await showModalBottomSheet<ImageSource>(
    context: context,
    builder: (BuildContext sheetContext) {
      return SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            ListTile(
              leading: const Icon(Icons.photo_camera_outlined),
              title: const Text('Take photo'),
              onTap: () => Navigator.of(sheetContext).pop(ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choose from gallery'),
              onTap: () => Navigator.of(sheetContext).pop(ImageSource.gallery),
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
        ),
      );
    },
  );
  if (source == null) return null;
  return ImagePicker().pickImage(
    source: source,
    maxWidth: 1800,
    maxHeight: 1800,
    imageQuality: 82,
  );
}

/// Circular profile photo picker for the Personal step.
class ProfilePhotoPicker extends ConsumerStatefulWidget {
  const ProfilePhotoPicker({super.key, this.onUploaded});

  /// Called with the stored URL once the upload succeeds.
  final ValueChanged<String?>? onUploaded;

  @override
  ConsumerState<ProfilePhotoPicker> createState() => _ProfilePhotoPickerState();
}

class _ProfilePhotoPickerState extends ConsumerState<ProfilePhotoPicker> {
  bool _uploading = false;
  bool _uploaded = false;
  File? _preview;
  String? _error;

  Future<void> _pickAndUpload() async {
    final XFile? picked = await pickRiderImage(context);
    if (picked == null || !mounted) return;

    setState(() {
      _preview = File(picked.path);
      _uploading = true;
      _error = null;
    });

    try {
      final String url = await ref.read(authRepositoryProvider).uploadDocument(
            filePath: picked.path,
            filename: picked.name,
            kind: 'profile',
          );
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _uploaded = true;
      });
      widget.onUploaded?.call(url);
    } on AppException catch (err) {
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _error = err.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _error = 'Upload failed. Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        GestureDetector(
          onTap: _uploading ? null : _pickAndUpload,
          child: Stack(
            clipBehavior: Clip.none,
            children: <Widget>[
              Container(
                height: 92,
                width: 92,
                decoration: const BoxDecoration(
                  color: AppColors.lightGrey,
                  shape: BoxShape.circle,
                ),
                clipBehavior: Clip.antiAlias,
                child: _preview == null
                    ? const Icon(Icons.person_outline_rounded, size: 44, color: AppColors.darkGrey)
                    : Image.file(_preview!, fit: BoxFit.cover),
              ),
              Positioned(
                right: -2,
                bottom: -2,
                child: Container(
                  height: 32,
                  width: 32,
                  decoration: const BoxDecoration(
                    color: AppColors.orange,
                    shape: BoxShape.circle,
                  ),
                  child: _uploading
                      ? const Padding(
                          padding: EdgeInsets.all(8),
                          child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.white),
                        )
                      : Icon(
                          _uploaded ? Icons.check_rounded : Icons.photo_camera_outlined,
                          size: 17,
                          color: AppColors.white,
                        ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text('Profile photo (optional)', style: AppTypography.bodyStrong),
        const SizedBox(height: 2),
        Text(
          _uploaded ? 'Uploaded — tap to change' : 'Add a clear photo for owner verification',
          style: AppTypography.caption,
          textAlign: TextAlign.center,
        ),
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          Text(
            _error!,
            style: AppTypography.caption.copyWith(color: AppColors.error),
            textAlign: TextAlign.center,
          ),
        ],
      ],
    );
  }
}

/// Tappable card that picks an image and uploads it to the rider document
/// bucket. Shows uploading / uploaded / error states inline.
class DocumentUploadTile extends ConsumerStatefulWidget {
  const DocumentUploadTile({
    super.key,
    required this.title,
    required this.kind,
    this.subtitle = 'Photo of the document · JPG, PNG up to 5 MB',
    this.icon = Icons.upload_file_outlined,
    this.onUploaded,
  });

  final String title;
  final String kind;
  final String subtitle;
  final IconData icon;
  final ValueChanged<String?>? onUploaded;

  @override
  ConsumerState<DocumentUploadTile> createState() => _DocumentUploadTileState();
}

class _DocumentUploadTileState extends ConsumerState<DocumentUploadTile> {
  bool _uploading = false;
  bool _uploaded = false;
  String? _error;

  Future<void> _pickAndUpload() async {
    final XFile? picked = await pickRiderImage(context);
    if (picked == null || !mounted) return;

    setState(() {
      _uploading = true;
      _error = null;
    });

    try {
      final String url = await ref.read(authRepositoryProvider).uploadDocument(
            filePath: picked.path,
            filename: picked.name,
            kind: widget.kind,
          );
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _uploaded = true;
      });
      widget.onUploaded?.call(url);
    } on AppException catch (err) {
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _error = err.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _uploading = false;
        _error = 'Upload failed. Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AppCard(
      onTap: _uploading ? null : _pickAndUpload,
      padding: const EdgeInsets.all(AppSpacing.md),
      borderColor: _uploaded ? AppColors.success : AppColors.border,
      child: Row(
        children: <Widget>[
          Container(
            height: 44,
            width: 44,
            decoration: BoxDecoration(
              color: _uploaded ? AppColors.successSoft : AppColors.lightGrey,
              borderRadius: AppRadius.smAll,
            ),
            child: Icon(
              _uploaded ? Icons.check_circle_outline_rounded : widget.icon,
              size: 22,
              color: _uploaded ? AppColors.success : AppColors.darkGrey,
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(widget.title, style: AppTypography.bodyStrong),
                const SizedBox(height: 2),
                Text(
                  _uploaded ? 'Uploaded — tap to replace' : widget.subtitle,
                  style: AppTypography.caption,
                ),
                if (_error != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  Text(_error!, style: AppTypography.caption.copyWith(color: AppColors.error)),
                ],
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          if (_uploading)
            const SizedBox(
              height: 20,
              width: 20,
              child: CircularProgressIndicator(strokeWidth: 2.2),
            )
          else
            Icon(
              _uploaded ? Icons.swap_horiz_rounded : Icons.upload_rounded,
              size: 22,
              color: AppColors.darkGrey,
            ),
        ],
      ),
    );
  }
}
