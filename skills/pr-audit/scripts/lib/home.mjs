import { homedir } from 'node:os';
import { join } from 'node:path';

/** User data root: profiles, findings and patterns live here, never inside the plugin. */
export function prAuditHome() {
  return process.env.PR_AUDIT_HOME || join(homedir(), '.config', 'pr-audit');
}

export function profilesDir() {
  return join(prAuditHome(), 'profiles');
}
