const LEGACY_STOCK_AVATAR_ID = '1534528741775';

/**
 * Strips the old hardcoded Unsplash stock photo and returns clean avatar URL or empty string.
 */
export function cleanAvatarUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes(LEGACY_STOCK_AVATAR_ID)) return '';
  return trimmed;
}

/**
 * Generates an initials avatar URL when a user/patient has not uploaded a photo.
 */
export function getInitialsAvatarUrl(name?: string): string {
  const safeName = (name || 'Patient').trim() || 'Patient';
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(safeName)}&background=EFF6FF&color=2563EB&size=200&bold=true`;
}

/**
 * Resolves a safe profile image URL: real uploaded S3/Google photo or clean initials fallback.
 */
export function resolveAvatarSrc(url?: string | null, name?: string): string {
  const clean = cleanAvatarUrl(url);
  return clean || getInitialsAvatarUrl(name);
}

/**
 * Compresses an image file client-side (max 600x600 JPEG) and uploads it to AWS S3 (`profile-photos/`).
 */
export async function uploadProfilePhotoToS3(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WEBP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 10 MB.');
  }

  const { dataUrl, blob } = await new Promise<{ dataUrl: string; blob: Blob | null }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected photo.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          const maxDim = 600;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl: String(ev.target?.result || ''), blob: null });
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          canvas.toBlob(
            (outBlob) => resolve({ dataUrl: compressedDataUrl, blob: outBlob }),
            'image/jpeg',
            0.85
          );
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(ev.target?.result || '');
    };
    reader.readAsDataURL(file);
  });

  const formData = new FormData();
  if (blob) {
    formData.append('file', blob, 'profile-photo.jpg');
  } else {
    formData.append('file', file);
  }
  formData.append('folder', 'profile-photos');

  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Upload failed (${res.status}): ${errText || 'Server error'}`);
  }

  const data = await res.json();
  if (data?.success && data?.url) {
    return String(data.url);
  }
  return dataUrl;
}
