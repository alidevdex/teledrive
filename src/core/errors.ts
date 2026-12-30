export type TeleDriveErrorCode =
  | 'CRYPTO_UNAVAILABLE'
  | 'ENCRYPTION_FAILED'
  | 'DECRYPTION_AUTH_FAILED'
  | 'TDLIB_NOT_CONNECTED'
  | 'TDLIB_UNAVAILABLE'
  | 'DATABASE_ERROR'
  | 'DUPLICATE_FILE'
  | 'INVALID_SETTING'
  | 'NETWORK_ERROR'
  | 'STORAGE_ERROR'
  | 'CANCELLED';

export class TeleDriveError extends Error {
  readonly code: TeleDriveErrorCode;

  constructor(code: TeleDriveErrorCode, message: string) {
    super(message);
    this.name = 'TeleDriveError';
    this.code = code;
  }
}
