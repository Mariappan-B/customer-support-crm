import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

// Valid bcrypt hash used only to keep timing similar when an email is unknown.
export const DUMMY_PASSWORD_HASH = '$2b$12$eZYgbs0.Tdup.hviKY8UPeNqnp1Uc9afxD6b9T5s1rWGVS92asi.q';

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
