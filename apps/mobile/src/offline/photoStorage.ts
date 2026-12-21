import { Directory, File, Paths } from 'expo-file-system';

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Copy picker cache files into app storage before recording an offline mutation. */
export async function persistPhoto(uri: string, mimeType: string, id: string): Promise<string> {
  const extension = extensions[mimeType];
  if (!extension) throw new Error('Unsupported photo type');
  const source = new File(uri);
  if (!source.exists || source.size > 5 * 1024 * 1024) throw new Error('Photo is unavailable or too large');
  const directory = new Directory(Paths.document, 'fieldpilot-photos');
  directory.create({ idempotent: true, intermediates: true });
  const destination = new File(directory, `${id}.${extension}`);
  await source.copy(destination);
  return destination.uri;
}

/** Remove app-owned copies only after the technician confirms sign-out. */
export function clearStoredPhotos(): void {
  const directory = new Directory(Paths.document, 'fieldpilot-photos');
  if (directory.exists) directory.delete();
}
