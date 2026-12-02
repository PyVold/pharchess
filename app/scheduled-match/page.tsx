import {env} from 'cloudflare:workers';
import {LanguagePicker} from '../../components/i18n';
import {ScheduledMatchPage} from '../../components/scheduled-matches';
import {getPlayerUser} from '../player-auth';
import {shareMetadata, shareOrigin} from '../../lib/share-metadata';
import {scheduledHref, scheduledModes, validScheduledId} from '../../lib/scheduled-match-types';
import {scheduledMatchView} from '../../lib/scheduled-matches';

export const dynamic = 'force-dynamic';
type Props = {searchParams: Promise<{id?: string}>};

export async function generateMetadata({searchParams}: Props) {
 const {id} = await searchParams;
 if (!validScheduledId(id) || !env.DB) return shareMetadata('تقويم الماتشات | PharChess', undefined, '/scheduled-match');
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

function ExitLink({details}: {details: boolean}) {
 return <a className="scheduled-exit" href={details ? '/scheduled-match' : '/'}>
  <span aria-hidden="true" className="scheduled-exit-arrow"/>
  <span lang="ar">{details ? 'رجوع للتقويم' : 'رجوع للرئيسية'}</span>
  <span lang="en">{details ? 'Back to calendar' : 'Back to home'}</span>
  <span lang="fr">{details ? 'Retour au calendrier' : 'Retour à l’accueil'}</span>
 </a>;
}

export default async function Page({searchParams}: Props) {
 const {id = ''} = await searchParams;
 const details = !!id;
 const initial = validScheduledId(id) && env.DB
  ? await getPlayerUser().then(account => scheduledMatchView(env.DB!.withSession('first-primary'), id, account?.userId)).catch(() => null)
  : null;
 return <main className="scheduled-page">
  <header className="scheduled-page-header">
   <nav aria-label="PharChess"><ExitLink details={details}/></nav>
   <LanguagePicker compact/>
  </header>
  <ScheduledMatchPage id={id} initial={initial}/>
 </main>;
}
