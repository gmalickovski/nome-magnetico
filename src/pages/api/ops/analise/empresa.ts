import { analystRoute } from '@/backend/ops/analyst-route';
import { POST as analyze } from '../../admin/analyze-company-live';

export const POST = analystRoute(analyze);
