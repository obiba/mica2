import { getDateLabel } from 'src/utils/dates';

type Translate = (key: string, named?: Record<string, unknown>) => string;

/** stored by the server in English (`GitService`, `AbstractGitPersistableResource`) */
const RESTORED = /^Restored revision ([0-9a-f]+) from (\S+)$/;

/** the comment of a revision in the interface language when the server wrote it, else as stored */
export function historyComment(comment: string | undefined, t: Translate): string {
  if (comment === 'Created') return t('history.created_comment');
  if (comment === 'Updated') return t('history.updated_comment');
  const restored = comment?.match(RESTORED);
  if (restored)
    return t('history.restored_comment', { date: getDateLabel(restored[2]), commit: restored[1]?.substring(0, 8) });
  return comment ?? '';
}
