import {env} from 'cloudflare:workers';
import {getAdminAccess} from '../../../lib/admin-access';
import {canOpenHorusOffice} from '../../../lib/admin-permission-keys';
import {response} from '../../../lib/community';
import {latestOfficeRun,runOffice} from '../../../lib/horus-office';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!canOpenHorusOffice(await getAdminAccess())) return response({error:'forbidden'},403);
    const run = await latestOfficeRun(env.DB!.withSession('first-primary'));
    return response({run});
  } catch {
    return response({error:'unavailable'},503);
  }
}

export async function POST(request:Request) {
  try {
    if (request.headers.get('Origin') !== new URL(request.url).origin ||
        !canOpenHorusOffice(await getAdminAccess())) return response({error:'forbidden'},403);
    const period = new URL(request.url).searchParams.get('period');
    if (period !== '24h' && period !== '7d') return response({error:'invalid_period'},400);
    const db = env.DB!;
    const run = await runOffice(db.withSession('first-primary'),period,db.withSession('first-unconstrained'));
    return run ? response({run}) : response({error:'busy'},409);
  } catch {
    return response({error:'unavailable'},503);
  }
}
