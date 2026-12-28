import { HttpInterceptorFn } from '@angular/common/http';
import { from, switchMap } from 'rxjs';

const API_PREFIX = '/api/';

async function getBodyBytes(body: unknown): Promise<Uint8Array> {
  if (body == null) {
    return new Uint8Array();
  }

  if (typeof body === 'string') {
    return new TextEncoder().encode(body);
  }

  if (body instanceof ArrayBuffer) {
    return new Uint8Array(body);
  }

  if (ArrayBuffer.isView(body)) {
    return new Uint8Array(
      body.buffer,
      body.byteOffset,
      body.byteLength
    );
  }

  if (body instanceof Blob) {
    return new Uint8Array(await body.arrayBuffer());
  }

  if (body instanceof URLSearchParams) {
    return new TextEncoder().encode(body.toString());
  }

  if (body instanceof FormData) {
    throw new Error(
      'FormData requires multipart serialization before hashing'
    );
  }

  return new TextEncoder().encode(JSON.stringify(body));
}

async function calculateSha256(body: unknown): Promise<string> {
  const bytes = await getBodyBytes(body);

  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);

  const hash = await crypto.subtle.digest('SHA-256', buffer);

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

export const apiPayloadHashInterceptor: HttpInterceptorFn = (req, next) => {
  const url = new URL(req.url, window.location.origin);

  const isApiRequest =
    url.origin === window.location.origin &&
    url.pathname.startsWith(API_PREFIX);

  const requiresPayloadHash =
    req.method === 'POST' || req.method === 'PUT';

  if (!isApiRequest || !requiresPayloadHash) {
    return next(req);
  }

  return from(calculateSha256(req.body)).pipe(
    switchMap(payloadHash => {
      const hashedRequest = req.clone({
        setHeaders: {
          'x-amz-content-sha256': payloadHash
        }
      });

      return next(hashedRequest);
    })
  );
};