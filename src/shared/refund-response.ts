/** The route's domain status, not transport success, drives the result screen. */
export function refundResult(status: number, body: unknown): 'pending' | 'confirmed' | null {
  if (!body || typeof body !== 'object' || !('success' in body) || body.success !== true || !('status' in body)) return null;
  if (status === 202 && body.status === 'pending') return 'pending';
  if (status === 200 && body.status === 'confirmed') return 'confirmed';
  return null;
}
