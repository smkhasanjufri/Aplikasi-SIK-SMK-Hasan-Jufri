import { handleLocalApiRequest } from './localBackend';

export function shouldUseStandaloneBackend(hostname: string, envStandalone?: string): boolean {
  if (envStandalone === 'true') return true;
  const host = hostname.toLowerCase();
  return (
    host.endsWith('.vercel.app') ||
    host === 'vercel.app' ||
    host.endsWith('.github.io') ||
    host === 'github.io' ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.pages.dev')
  );
}

let inMemoryToken: string | null = null;
let useStandaloneBackend = shouldUseStandaloneBackend(
  typeof window !== 'undefined' ? window.location.hostname : '',
  import.meta.env?.VITE_STANDALONE_MODE as string | undefined,
);

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<T> {
  if (useStandaloneBackend) {
    return handleLocalApiRequest<T>(url, {
      method: options.method,
      body: options.body,
      token: inMemoryToken,
    });
  }

  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const normalizedUrl = url.startsWith('/api/') ? `.${url}` : url;

  try {
    const res = await fetch(normalizedUrl, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    // Static hosting (GitHub Pages / Netlify / SPA fallback) serves HTML or 404/405 for /api/*
    if (!isJson && (res.status === 404 || res.status === 405 || res.status === 501 || res.ok)) {
      useStandaloneBackend = true;
      return handleLocalApiRequest<T>(url, {
        method,
        body: options.body,
        token: inMemoryToken,
      });
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        typeof (data as { error?: string }).error === 'string'
          ? (data as { error: string }).error
          : `Permintaan gagal (${res.status})`;
      throw new Error(message);
    }
    return data as T;
  } catch (err) {
    if (err instanceof TypeError) {
      useStandaloneBackend = true;
      return handleLocalApiRequest<T>(url, {
        method,
        body: options.body,
        token: inMemoryToken,
      });
    }
    throw err;
  }
}

export async function fileToImageDataUrl(
  file: File,
  maxWidth = 1400,
  quality = 0.88,
): Promise<string> {
  const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!validTypes.includes(file.type.toLowerCase())) {
    throw new Error('Gunakan berkas gambar PNG, JPG, atau WEBP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran berkas maksimal 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.round(img.width * scale);
        const targetH = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputType, quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function triggerTextDownload(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
