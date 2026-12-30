import { auth } from '@/lib/firebase';

export interface ImageKitUploadAuthResponse {
  ok: boolean;
  configured: boolean;
  mode: 'imagekit' | 'local_fallback';
  publicKey?: string;
  urlEndpoint?: string;
  folder?: string;
  isPrivateFile?: boolean;
  token?: string;
  expire?: number;
  signature?: string;
}

export interface MediaUploadResult {
  url: string;
  fileId?: string;
  filePath?: string;
  provider: 'imagekit' | 'local_fallback';
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function resolveApiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  if (parts.length !== 2) {
    throw new Error('Invalid image payload.');
  }
  const mimeMatch = parts[0].match(/^data:([^;]+);base64$/i);
  const mime = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg';
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new Error('Unsupported format. Please select PNG, JPG, or WebP.');
  }
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error('Image exceeds the 5 MB upload limit.');
  }
  return new Blob([bytes], { type: mime });
}

async function requestImageKitAuth(
  purpose: 'avatar' | 'reportbug'
): Promise<ImageKitUploadAuthResponse> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: true,
      configured: false,
      mode: 'local_fallback',
      folder: purpose === 'reportbug' ? '/nyrven/reportbug' : '/nyrven/avatar',
      isPrivateFile: purpose === 'reportbug',
    };
  }
  const idToken = await user.getIdToken();
  const res = await fetch(resolveApiUrl(`/api/media/imagekit-auth?purpose=${purpose}`), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error('Unable to obtain secure ImageKit upload signature.');
  }
  return (await res.json()) as ImageKitUploadAuthResponse;
}

/**
 * Uploads a cropped profile avatar through ImageKit using backend-signed auth parameters.
 * Falls back cleanly to the validated data URL if ImageKit env keys are not yet configured.
 */
export async function uploadAvatarToImageKit(
  dataUrl: string,
  fileName = 'nyrven-avatar.jpg'
): Promise<MediaUploadResult> {
  const blob = dataUrlToBlob(dataUrl);
  const authPayload = await requestImageKitAuth('avatar');

  if (
    !authPayload.configured ||
    !authPayload.publicKey ||
    !authPayload.signature ||
    !authPayload.token ||
    !authPayload.expire
  ) {
    return { url: dataUrl, provider: 'local_fallback' };
  }

  const cleanFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'nyrven-avatar.jpg';
  const form = new FormData();
  form.append('file', blob, cleanFileName);
  form.append('fileName', cleanFileName);
  form.append('publicKey', authPayload.publicKey);
  form.append('signature', authPayload.signature);
  form.append('expire', String(authPayload.expire));
  form.append('token', authPayload.token);
  form.append('folder', authPayload.folder || '/nyrven/avatar');
  form.append('useUniqueFileName', 'true');
  form.append('isPrivateFile', 'false');

  const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    body: form,
  });

  const body = (await uploadRes.json().catch(() => ({}))) as {
    url?: string;
    fileId?: string;
    filePath?: string;
    message?: string;
  };

  if (!uploadRes.ok || typeof body.url !== 'string' || !body.url.startsWith('https://')) {
    throw new Error(body.message || 'ImageKit avatar upload failed. Please try again.');
  }

  return {
    url: body.url,
    fileId: body.fileId,
    filePath: body.filePath,
    provider: 'imagekit',
  };
}

/**
 * Uploads a Report Bug screenshot as a PRIVATE ImageKit file (`/nyrven/reportbug`).
 * Private files can only be viewed via Admin-verified signed URLs from `/api/media/sign-private`.
 */
export async function uploadReportBugScreenshot(file: File): Promise<MediaUploadResult> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Unsupported screenshot format. Please choose PNG, JPG, or WebP.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Selected file exceeds the 5 MB upload size limit.');
  }

  const authPayload = await requestImageKitAuth('reportbug');
  if (
    !authPayload.configured ||
    !authPayload.publicKey ||
    !authPayload.signature ||
    !authPayload.token ||
    !authPayload.expire
  ) {
    return { url: '', provider: 'local_fallback' };
  }

  const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'bug-screenshot.png';
  const form = new FormData();
  form.append('file', file, cleanFileName);
  form.append('fileName', cleanFileName);
  form.append('publicKey', authPayload.publicKey);
  form.append('signature', authPayload.signature);
  form.append('expire', String(authPayload.expire));
  form.append('token', authPayload.token);
  form.append('folder', authPayload.folder || '/nyrven/reportbug');
  form.append('useUniqueFileName', 'true');
  form.append('isPrivateFile', 'true');

  const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    body: form,
  });

  const body = (await uploadRes.json().catch(() => ({}))) as {
    url?: string;
    fileId?: string;
    filePath?: string;
    message?: string;
  };

  if (!uploadRes.ok || typeof body.filePath !== 'string') {
    throw new Error(body.message || 'ImageKit screenshot upload failed. Please try again.');
  }

  return {
    url: body.url || '',
    fileId: body.fileId,
    filePath: body.filePath,
    provider: 'imagekit',
  };
}
