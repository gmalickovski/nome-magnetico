import type { APIRoute } from 'astro';
import { handleAccessLifecycle } from '../../../backend/lifecycle/access-lifecycle';

export const POST: APIRoute = ({ request }) => handleAccessLifecycle(request);
