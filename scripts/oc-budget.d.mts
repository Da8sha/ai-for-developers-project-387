export interface BudgetComment {
  body: string;
  author: { login: string };
}

export function markerFor(
  commentId: string | number,
  runId: string | number,
  runAttempt: string | number,
): string;
export function exceededMarkerFor(commentId: string | number): string;
export function isTrustedBot(comment: unknown): boolean;
export function parseTrustedMarkers(
  comments: BudgetComment[],
): Array<{ commentId: string; runId: string; runAttempt: string }>;
export function hasExceededNotice(
  comments: BudgetComment[],
  commentId: string | number,
): boolean;
export function decideBudget(input: {
  comments: BudgetComment[];
  commentId: string | number;
  runId: string | number;
  runAttempt: string | number;
  limit: number;
}): { allowed: boolean; reason: string; used: number };
export function normalizeRestComments(
  items: Array<{ body?: string; user?: { login?: string } }>,
): BudgetComment[];
