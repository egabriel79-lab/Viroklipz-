/**
 * Generates a deterministic chat room ID for any two users (A and B)
 * by sorting their UIDs alphabetically and joining with an underscore.
 */
export function getChatId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}
