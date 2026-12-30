import 'server-only';

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

type EncryptedSecret = {
  ciphertext: string;
  iv: string;
  tag: string;
};

function encryptionKey(): Buffer {
  const value = process.env.TWILIO_CREDENTIALS_ENCRYPTION_KEY?.trim();
  if (!value) {
    throw new Error('TWILIO_CREDENTIALS_ENCRYPTION_KEY is not configured.');
  }

  const key =
    /^[a-f0-9]{64}$/i.test(value)
      ? Buffer.from(value, 'hex')
      : Buffer.from(value, 'base64');

  if (key.length !== 32) {
    throw new Error('TWILIO_CREDENTIALS_ENCRYPTION_KEY must decode to 32 bytes.');
  }
  return key;
}

export function encryptTwilioSecret(secret: string): EncryptedSecret {
  if (!secret) throw new Error('A Twilio secret is required.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptTwilioSecret(input: EncryptedSecret): string {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(input.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(input.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(input.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
