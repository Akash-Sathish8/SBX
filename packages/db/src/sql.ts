// SQL helpers. escapeLike lives with the data layer because it escapes the
// wildcard characters of a SQL LIKE pattern — nothing to do with search ranking.
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => '\\' + c)
}
