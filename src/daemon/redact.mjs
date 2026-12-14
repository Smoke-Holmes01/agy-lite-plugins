import fsSafe from '../utils/fs-safe.cjs';

const { sanitizeSecretText } = fsSafe;

export { sanitizeSecretText };

export function sanitizeLogLine(line) {
  return sanitizeSecretText(String(line ?? '')).replace(/[\r\n]+/g, ' ').trim();
}
