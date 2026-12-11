import { describe, expect, it } from 'vitest';
import { historyComment } from './history';

const t = (key: string, named?: Record<string, unknown>) => (named ? `${key} ${named.commit}` : key);

describe('historyComment', () => {
  it('translates the comments written by the server, keeps the others', () => {
    expect(historyComment('Created', t)).toBe('history.created_comment');
    expect(historyComment('Updated', t)).toBe('history.updated_comment');
    expect(historyComment('Restored revision 6e404b840abcdef from 2026-12-10T13:29:49Z', t)).toBe(
      'history.restored_comment 6e404b84',
    );
    expect(historyComment("Restored revision from 'Dec 10, 2026 1:29 PM' (6e404b840...)", t)).toBe(
      "Restored revision from 'Dec 10, 2026 1:29 PM' (6e404b840...)",
    );
    expect(historyComment('my comment', t)).toBe('my comment');
    expect(historyComment(undefined, t)).toBe('');
  });
});
