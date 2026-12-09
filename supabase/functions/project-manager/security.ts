export function shouldDenyBlockedUser(
  isSuperAdmin: boolean,
  hasVerifiedUser: boolean,
  isBlocked: boolean | null,
): boolean {
  return !isSuperAdmin && hasVerifiedUser && isBlocked !== false;
}

function isSafeRelativeFilePath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const path = value.trim();
  return Boolean(
    path &&
      path.length <= 300 &&
      !path.startsWith("/") &&
      !path.includes("\\") &&
      !path.includes("\0") &&
      /^[A-Za-z0-9._\-/@ ]+$/.test(path) &&
      !path.split("/").some((segment) => segment === "" || segment === "." || segment === ".."),
  );
}

export function removedProjectFilePaths(previousFiles: unknown, replacementPaths: string[]): string[] {
  if (!Array.isArray(previousFiles)) return [];

  const replacement = new Set(replacementPaths);
  const removed = new Set<string>();
  for (const file of previousFiles) {
    const path = file && typeof file === "object" ? (file as { path?: unknown }).path : undefined;
    if (isSafeRelativeFilePath(path) && !replacement.has(path.trim())) removed.add(path.trim());
  }
  return [...removed];
}