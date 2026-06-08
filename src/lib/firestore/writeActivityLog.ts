import { toast } from 'sonner';
import { createActivityLog, type ActivityLogInput } from '@/lib/firestore/activityLogs';

export function resolveExecutive(
  user: { displayName?: string | null; email?: string | null } | null | undefined,
  fallback?: string,
): string {
  const named = fallback?.trim();
  if (named) return named;
  if (user?.displayName?.trim()) return user.displayName.trim();
  if (user?.email?.trim()) return user.email.trim();
  return 'System';
}

/** Writes an activity log and surfaces failures to the user. Returns true on success. */
export async function writeActivityLogSafe(
  input: ActivityLogInput,
  options?: { silent?: boolean },
): Promise<boolean> {
  try {
    await createActivityLog(input);
    return true;
  } catch (err) {
    console.error('Failed to write activity log:', err);
    if (!options?.silent) {
      toast.error(
        err instanceof Error
          ? `Action saved, but log failed: ${err.message}`
          : 'Action saved, but activity log could not be recorded. Check your connection.',
      );
    }
    return false;
  }
}
