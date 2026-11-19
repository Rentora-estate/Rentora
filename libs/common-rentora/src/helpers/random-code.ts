
import { randomInt } from 'node:crypto';

export function randomCode(): number {
  return randomInt(1_000_000, 10_000_000);
}
