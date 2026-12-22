import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

/// Photo selected by the rider for the proof-of-delivery upload.
class PickedProofPhoto {
  const PickedProofPhoto({required this.path, required this.filename});

  final String path;
  final String filename;
}

/// Captures or selects a proof-of-delivery photo. Abstracted so widget tests
/// can return a fixture without touching the camera or gallery.
abstract class ProofPhotoPicker {
  Future<PickedProofPhoto?> pickPhoto();
}

class ImagePickerProofPhotoPicker implements ProofPhotoPicker {
  const ImagePickerProofPhotoPicker();

  @override
  Future<PickedProofPhoto?> pickPhoto() async {
    final XFile? file = await ImagePicker().pickImage(
      source: ImageSource.camera,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 75,
    );
    if (file == null) return null;
    final String name = file.name.trim().isEmpty ? 'proof.jpg' : file.name.trim();
    return PickedProofPhoto(path: file.path, filename: name);
  }
}

final proofPhotoPickerProvider = Provider<ProofPhotoPicker>((Ref ref) {
  return const ImagePickerProofPhotoPicker();
});
