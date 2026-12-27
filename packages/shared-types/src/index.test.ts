import { describe, expect, it } from 'vitest';
import { ROLE_DESCRIPTIONS, USER_ROLES } from './index.js';

describe('shared-types roles', () => {
  it('defines all five required platform roles with descriptions', () => {
    expect(USER_ROLES).toEqual(['student', 'educator', 'problem_setter', 'moderator', 'admin']);
    for (const role of USER_ROLES) {
      expect(ROLE_DESCRIPTIONS[role]).toBeTruthy();
    }
  });
});
