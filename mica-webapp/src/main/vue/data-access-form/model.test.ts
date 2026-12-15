import { describe, it, expect } from 'vitest';
import { hasContent } from './model';

describe('hasContent', () => {
  it('is false for a new form', () => {
    expect(hasContent({})).toBe(false);
    expect(hasContent(undefined)).toBe(false);
    expect(hasContent(null)).toBe(false);
  });

  it('is false when only empty values are stored', () => {
    expect(hasContent({ title: '', summary: '  ', members: [], contact: { name: '' }, files: [{}] })).toBe(false);
  });

  it('is true once a field is filled in', () => {
    expect(hasContent({ title: 'Study' })).toBe(true);
    expect(hasContent({ contact: { name: 'Jane' } })).toBe(true);
    expect(hasContent({ members: [{ email: 'a@b.c' }] })).toBe(true);
  });

  it('counts false and 0 as answers', () => {
    expect(hasContent({ consent: false })).toBe(true);
    expect(hasContent({ count: 0 })).toBe(true);
  });
});
