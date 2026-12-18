import { analystRoute } from '@/backend/ops/analyst-route';
import { POST as analyze } from '../../admin/analyze-social-live';

export const POST = analystRoute(analyze);
