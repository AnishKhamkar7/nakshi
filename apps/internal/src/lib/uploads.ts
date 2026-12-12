import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_PHOTOS_PER_UPLOAD = 8;

export function getUploadDir(): string {
  if (process.env.INVENTORY_UPLOAD_DIR) {
    return path.resolve(process.env.INVENTORY_UPLOAD_DIR);
  }

  const cwd = process.cwd();
  const monorepoAppDir = path.join(cwd, 'apps', 'internal');
  const baseDir = existsSync(path.join(monorepoAppDir, 'package.json')) ? monorepoAppDir : cwd;
  return path.join(baseDir, 'uploads', 'inventory');
}

export interface SavedPhoto {
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
}

export function validatePhotoFile(file: File): string | null {
  if (!file || file.size === 0) {
    return 'Empty file cannot be uploaded.';
  }
  if (!ALLOWED_MIME_TYPES[file.type]) {
    return `Unsupported image type "${file.type || 'unknown'}". Allowed: JPG, PNG, WebP, GIF, AVIF.`;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return `Photo "${file.name}" exceeds the 8 MB limit.`;
  }
  return null;
}

export async function savePhotoFile(file: File): Promise<SavedPhoto> {
  const validationError = validatePhotoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = ALLOWED_MIME_TYPES[file.type] ?? '.jpg';
  const filename = `${randomUUID()}${ext}`;
  const uploadDir = getUploadDir();

  await mkdir(uploadDir, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  const targetPath = path.join(uploadDir, filename);
  await writeFile(targetPath, buffer);

  return {
    filename,
    originalName: path.basename(file.name || `photo${ext}`),
    mimeType: file.type,
    size: file.size,
    url: `/api/inventory/photos/${encodeURIComponent(filename)}`,
  };
}

export async function deletePhotoFile(filename: string): Promise<void> {
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) return;

  const uploadDir = getUploadDir();
  const targetPath = path.resolve(uploadDir, safeName);
  if (!targetPath.startsWith(path.resolve(uploadDir) + path.sep)) return;

  try {
    await unlink(targetPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function readPhotoFile(
  filename: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename) return null;

  const uploadDir = getUploadDir();
  const targetPath = path.resolve(uploadDir, safeName);
  if (!targetPath.startsWith(path.resolve(uploadDir) + path.sep)) return null;

  try {
    const buffer = await readFile(targetPath);
    const ext = path.extname(safeName).toLowerCase();
    return {
      buffer,
      mimeType: EXT_TO_MIME[ext] ?? 'application/octet-stream',
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}
