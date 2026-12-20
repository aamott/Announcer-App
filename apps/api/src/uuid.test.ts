import { describe, expect, it } from 'vitest';
import { isUuid } from './uuid.js';

describe('isUuid', () => {
  it.each([
    'a3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f70',
    'A3F5E1B2-9C4D-4E8F-9A01-2B3C4D5E6F70',
    '00000000-0000-0000-0000-000000000000',
  ])('accepts %s', (value) => {
    expect(isUuid(value)).toBe(true);
  });

  it.each([
    '',
    'a3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f7',
    'a3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f700',
    'a3f5e1b29c4d4e8f9a012b3c4d5e6f70',
    'g3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f70',
    'a3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f70 ',
    ' a3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f70',
    'a3f5e1b2-9c4d-4e8f-9a01-2b3c4d5e6f70\n',
    '00000000-0000-0000-0000-000000000001,is_admin.eq.true',
    '00000000-0000-0000-0000-000000000001%20or%20id.neq.null',
  ])('rejects %j', (value) => {
    expect(isUuid(value)).toBe(false);
  });
});
