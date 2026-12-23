/**
 * Reads a reply from this app's own API. A gateway timeout or crash page is
 * not JSON, so that case gets a readable message instead of a parse error.
 */
export async function readApiResponse<T>(res: Response, fallback: string): Promise<T> {
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error(`The server's reply could not be read (HTTP ${res.status}). Please try again.`);
  }
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? fallback);
  return data as T;
}
