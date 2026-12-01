import {env} from 'cloudflare:workers';
import {ScheduledMatchPage} from '../../components/scheduled-matches';
import {getPlayerUser} from '../player-auth';
import {shareMetadata, shareOrigin} from '../../lib/share-metadata';
import {scheduledHref, scheduledModes, validScheduledId} from '../../lib/scheduled-match-types';
import {scheduledMatchView} from '../../lib/scheduled-matches';

export const dynamic = 'force-dynamic';
type Props = {searchParams: Promise<{id?: string}>};

export async function generateMetadata({searchParams}: Props) {
 const {id} = await searchParams;
 if (!validScheduledId(id) || !env.DB) return shareMetadata('الماتشات المجدولة | PharChess', undefined, '/scheduled-match');
 try {
  const match = await scheduledMatchView(env.DB.withSession('first-primary'), id);
  if (match) {
   const names = match.players.map(player => player.name).join(' · ');
   const date = new Intl.DateTimeFormat('ar-EG', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'}).format(match.startAt);
   const desc = [scheduledModes[match.mode], names, date + ' UTC'].join(' · ');
   const cover = match.banner?.image ? {url: shareOrigin + '/api/banners/image?id=' + match.banner.image, alt: match.title} : undefined;
   return shareMetadata(match.title + ' | PharChess', desc, scheduledHref(id), cover);
  }
 } catch {}
 return shareMetadata('ماتش مجدول | PharChess', undefined, scheduledHref(id));
}

export default async function Page({searchParams}: Props) {
 const {id} = await searchParams;
 if (!id || !validScheduledId(id) || !env.DB) return <ScheduledMatchPage id={id || ''} initial={null}/>;
 const account = await getPlayerUser();
 const initial = await scheduledMatchView(env.DB.withSession('first-primary'), id, account?.userId).catch(() => null);
 return <ScheduledMatchPage id={id} initial={initial}/>;
}
