import { analystRoute } from '@/backend/ops/analyst-route';
import { POST as analyze } from '../../admin/save-analysis';

export const POST = analystRoute(analyze);
