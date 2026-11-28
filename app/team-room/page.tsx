import {redirect} from 'next/navigation';
import {appRoute} from '../../lib/app-navigation';

export const dynamic = 'force-dynamic';

export default async function Page({searchParams}:{searchParams:Promise<{room?:string}>}) {
  const {room} = await searchParams;
  redirect(appRoute('team-room','','','','',{team:room}));
}
