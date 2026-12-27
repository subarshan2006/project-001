import { describe, expect, it } from 'vitest';
import { parseEnv } from '../config/env.js';

describe('API environment configuration', () => {
  it('applies valid defaults for local development', () => {
    const parsed = parseEnv({});
    expect(parsed.PORT).toBe(4000);
    expect(parsed.MONGODB_URI).toContain('mongodb://');
    expect(parsed.REDIS_URL).toContain('redis://');
  });

  it('rejects short JWT secrets', () => {
    expect(() =>
      parseEnv({
        JWT_ACCESS_SECRET: 'too-short',
      }),
    ).toThrow();
  });
});
