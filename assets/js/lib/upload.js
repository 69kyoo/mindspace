// Image uploads: the same limits are enforced by the storage buckets.
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateUpload(file) {
  if (!IMAGE_TYPES.includes(file?.type)) return 'Csak kép küldhető (PNG, JPG, GIF, WEBP).';
  if (file.size > MAX_IMAGE_BYTES) return 'A kép legfeljebb 5 MB lehet.';
  return null;
}
