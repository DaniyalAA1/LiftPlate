/**
 * An id made from base that no entry has yet. Two entries logged in the same millisecond
 * (a double tap on a repeat button) would otherwise share one, and removing either would
 * remove both.
 */
export function uniqueId(base: string, entries: { id: string }[]): string {
  const taken = new Set(entries.map((entry) => entry.id))
  if (!taken.has(base)) return base
  let count = 2
  while (taken.has(`${base}-${count}`)) count += 1
  return `${base}-${count}`
}
