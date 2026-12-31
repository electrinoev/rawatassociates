import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { getApp } from 'firebase/app';

/**
 * Compresses an image selected from mobile camera/gallery to a crisp JPEG
 * (max 1280px wide, quality 0.82) and uploads it to Firebase Storage.
 */
async function compressImage(file: File, maxWidth = 1280, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function uploadImageFromDevice(
  file: File,
  folder: 'vehicles' | 'brand' | 'hero'
): Promise<string> {
  const storage = getStorage(getApp());
  const compressed = await compressImage(file);
  const ext = file.type === 'image/svg+xml' ? 'svg' : file.type === 'image/png' ? 'png' : 'jpg';
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 40);
  const path = `${folder}/${Date.now()}_${safeName}.${ext}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, compressed, {
    contentType: compressed.type || file.type || 'image/jpeg',
  });
  return getDownloadURL(storageRef);
}
