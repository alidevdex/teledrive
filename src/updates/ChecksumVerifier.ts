import { File } from 'expo-file-system';

import { CryptoBridge } from '@/security/CryptoBridge';
import { ChecksumResult } from './types';

function normalizeHex(hex: string): string {
  return hex.trim().toLowerCase();
}

export function isValidSha256(hex: string | null | undefined): boolean {
  return Boolean(hex && /^[a-f0-9]{64}$/i.test(hex.trim()));
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function computeSubtleSha256(bytes: Uint8Array): Promise<string | null> {
  const subtle = globalThis?.crypto?.subtle;
  if (!subtle) return null;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Verifies downloaded update artifacts: existence, byte size match, and SHA-256 checksum
 * (via native streaming Android CryptoBridge or WebCrypto fallback) when SHA-256 is published.
 */
export const ChecksumVerifier = {
  async computeFileSha256(localUri: string): Promise<string | null> {
    if (CryptoBridge.isNativeAvailable()) {
      try {
        return normalizeHex(await CryptoBridge.computeSha256(localUri));
      } catch {
        // Fallback below
      }
    }
    try {
      const file = new File(localUri);
      if (!file.exists) return null;
      const bytes = await file.bytes();
      return await computeSubtleSha256(bytes);
    } catch {
      return null;
    }
  },

  async verifyFile(params: {
    localUri: string;
    expectedSha256: string | null;
    expectedSizeBytes?: number;
  }): Promise<ChecksumResult> {
    const file = new File(params.localUri);
    if (!file.exists) {
      return {
        status: 'missing_file',
        expectedSha256: params.expectedSha256,
        actualSha256: null,
        actualSizeBytes: null,
        message: 'Downloaded APK file was not found.',
      };
    }

    const actualSize = typeof file.size === 'number' ? file.size : null;
    if (
      typeof params.expectedSizeBytes === 'number' &&
      params.expectedSizeBytes > 0 &&
      actualSize !== null &&
      actualSize !== params.expectedSizeBytes
    ) {
      return {
        status: 'size_mismatch',
        expectedSha256: params.expectedSha256,
        actualSha256: null,
        actualSizeBytes: actualSize,
        message: `Size mismatch: expected ${params.expectedSizeBytes} bytes, got ${actualSize}.`,
      };
    }

    const actualSha256 = await this.computeFileSha256(params.localUri);

    if (!isValidSha256(params.expectedSha256)) {
      return {
        status: 'unavailable',
        expectedSha256: null,
        actualSha256,
        actualSizeBytes: actualSize,
        message: actualSha256
          ? 'No SHA-256 published by release; file size verified.'
          : 'No SHA-256 published by release.',
      };
    }

    const expected = normalizeHex(params.expectedSha256!);
    if (!actualSha256) {
      return {
        status: 'unavailable',
        expectedSha256: expected,
        actualSha256: null,
        actualSizeBytes: actualSize,
        message: 'SHA-256 provider unavailable on this runtime.',
      };
    }

    if (actualSha256 !== expected) {
      return {
        status: 'mismatch',
        expectedSha256: expected,
        actualSha256,
        actualSizeBytes: actualSize,
        message: 'SHA-256 checksum verification failed. File may be corrupted.',
      };
    }

    return {
      status: 'verified',
      expectedSha256: expected,
      actualSha256,
      actualSizeBytes: actualSize,
      message: 'SHA-256 checksum verified.',
    };
  },
};
