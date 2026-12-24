/**
 * Loops over a Supabase/PostgREST paginated query using .range(offset, offset + pageSize - 1)
 * until a page returns fewer than pageSize rows, eliminating the 1,000-row truncation limit.
 *
 * Callers MUST apply deterministic .order(...) clauses before .range(...) inside fetchPage.
 */
export async function fetchAllPaginated<T>(
  fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000
): Promise<T[]> {
  const results: T[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(error.message);
    }
    const batch = data || [];
    results.push(...batch);
    if (batch.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return results;
}
