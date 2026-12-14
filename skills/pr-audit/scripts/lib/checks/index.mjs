import { changeset, migrationOrder } from './repo.mjs';
import { hardcodedCount, historyWording, prBodySha, unsourcedClaim } from './text.mjs';

/** id → (ctx: CheckContext) => CheckResult. A profile enables checks by listing ids in profile.checks. */
export const CHECKS = {
  'pr-body-sha': prBodySha,
  'hardcoded-count': hardcodedCount,
  'unsourced-claim': unsourcedClaim,
  'history-wording': historyWording,
  'migration-order': migrationOrder,
  changeset,
};
