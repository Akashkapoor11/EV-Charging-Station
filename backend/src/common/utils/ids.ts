import { randomBytes } from 'node:crypto';

export function createReference(prefix: string): string {
  const date = new Date();
  const stamp = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}`;
  return `${prefix}-${stamp}-${randomBytes(3).toString('hex').toUpperCase()}`;
}
