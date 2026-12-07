import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { readUri } from './files';
import type { MediaInfo } from './media';

export type Picked = { bytes: Uint8Array; info: MediaInfo };

export type PhotoSource = 'library' | 'camera';

const PHOTO_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false };

export async function pickPhoto(source: PhotoSource): Promise<Picked | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(PHOTO_OPTIONS) : await ImagePicker.launchImageLibraryAsync(PHOTO_OPTIONS);
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return {
    bytes: await readUri(asset.uri),
    info: { mime: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height, name: asset.fileName ?? undefined },
  };
}

export async function pickDocument(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return {
    bytes: await readUri(asset.uri),
    info: { mime: asset.mimeType ?? 'application/octet-stream', name: asset.name },
  };
}
