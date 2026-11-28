'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {OfficePeriod,OfficeRun} from '../lib/horus-office';
import {useI18n} from './i18n';
import styles from './horus-office.module.css';

const endpoint = '/api/horus-office';
const roles = {
  horus:['حورس','التشغيل'],
  anubis:['أنوبيس','جودة البحث عن منافس'],
} as const;
const states = {ready:'جاهز',running:'شغّال',done:'خلص',error:'حصل خطأ'} as const;
const periods = {'24h':'آخر 24 ساعة','7d':'آخر 7 أيام'} as const;
const empty = 'البيانات غير متاحة';

export function HorusOffice({refreshKey}:{refreshKey:number}) {
  const {t,language} = useI18n();
  const [period,setPeriod] = useState<OfficePeriod>('24h');
  const [run,setRun] = useState<OfficeRun|null>(null);
  const [loading,setLoading] = useState(true);
  const [posting,setPosting] = useState(false);
  const [error,setError] = useState('');
  const inFlight = useRef(false);
  const running = !!run && run.finished === null;
  const locale = {ar:'ar-EG',en:'en-GB',fr:'fr-FR'}[language];
  const date = (value:number) => new Intl.DateTimeFormat(locale,{
    dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Brussels',
  }).format(value);
  const number = (value:number|null) => value === null ? t(empty) : new Intl.NumberFormat(locale).format(value);
  const seconds = (ms:number|null) => ms === null ? t(empty) : new Intl.NumberFormat(locale,{
    style:'unit',unit:'second',maximumFractionDigits:3,
  }).format(ms/1000);

  const update = useCallback((next:OfficeRun|null) => {
    setRun(current=>{
      if (!current || !next) return next ?? current;
      if (current.started > next.started || (current.started === next.started && current.finished !== null)) return current;
      if (current.started === next.started && next.finished === null) {
        return {...next,
          horus:next.horus.status==='running' ? current.horus : next.horus,
          anubis:next.anubis.status==='running' ? current.anubis : next.anubis,
        };
      }
      return next;
    });
  },[]);

  const refresh = useCallback(async (signal?:AbortSignal) => {
    try {
      const response = await fetch(endpoint,{cache:'no-store',signal});
      if (!response.ok) throw Error(response.status===403?'forbidden':'unavailable');
      const data = await response.json() as {run:OfficeRun|null};
      if (!signal?.aborted) {
        update(data.run);
        setError('');
      }
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error && err.message==='forbidden'?'الصلاحية غير متاحة لحسابك':'تعذر تحميل تقرير المكتب');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  },[update]);

  useEffect(()=>{
    const controller = new AbortController();
    void refresh(controller.signal);
    return ()=>controller.abort();
  },[refreshKey,refresh]);

  useEffect(()=>{
    if (!posting && !running) return;
    const controller = new AbortController();
    const timer = window.setInterval(()=>void refresh(controller.signal),1000);
    return ()=>{
      window.clearInterval(timer);
      controller.abort();
    };
  },[posting,running,refresh]);

  async function start() {
    if (inFlight.current || running || loading) return;
    inFlight.current = true;
    setPosting(true);
    setError('');
    try {
      const response = await fetch(endpoint+'?period='+period,{method:'POST'});
      if (response.status===409) {
        await refresh();
        return;
      }
      if (!response.ok) throw Error(response.status===403?'forbidden':'unavailable');
      const data = await response.json() as {run:OfficeRun};
      update(data.run);
    } catch (err) {
      setError(err instanceof Error && err.message==='forbidden'?'الصلاحية غير متاحة لحسابك':'تعذر تشغيل تقرير المكتب');
    } finally {
      inFlight.current = false;
      setPosting(false);
    }
  }

  const tracking = run?.trackingSince;
  const operations = run?.horus.status==='done' ? run.horus.result : null;
  const quality = run?.anubis.status==='done' ? run.anubis.result : null;
  const matches = operations?.matches;
  const searches = operations?.searches;
  const hasSearches = !!tracking && !!run && tracking<run.started;
  const matchCount = (value:number|undefined) => number(value && value>0 ? value : matches?.started && !matches.missing ? value??null : null);
  const searchCount = (value:number|undefined) => number(value && value>0 ? value : hasSearches && tracking <= run!.from ? value??null : null);

  function metric(label:string,value:string,definition:string) {
    return <div key={label}><dt>{t(label)}</dt><dd>{value}<small>{t(definition)}</small></dd></div>;
  }

  return <section className={styles.office} aria-labelledby="horus-office-title">
    <header className={styles.header}>
      <div>
        <h2 id="horus-office-title">{t('مكتب حورس')}</h2>
        {run && <div className={styles.runInfo}>
          <div>{t('آخر تشغيل')} · {date(run.started)}</div>
          <div>{t(periods[run.period])} · <bdi>{date(run.from)} – {date(run.started)}</bdi></div>
        </div>}
      </div>
      <form className={styles.controls} onSubmit={event=>{event.preventDefault();void start()}}>
        <label>{t('فترة التقرير')}
          <select value={period} disabled={posting||running} onChange={event=>setPeriod(event.target.value as OfficePeriod)}>
            <option value="24h">{t(periods['24h'])}</option>
            <option value="7d">{t(periods['7d'])}</option>
          </select>
        </label>
        <button className="gold-btn" disabled={loading||posting||running}>{t('شغّل التقرير')}</button>
      </form>
    </header>
    {(loading || posting && !running) && <p role="status">{t(loading?'جاري التحميل…':'جاري إرسال الطلب…')}</p>}
    {error && <p role="alert" className={styles.error}>{t(error)}</p>}
    <div className={styles.desks}>
      {(['horus','anubis'] as const).map(agent=>{
        const task = run?.[agent];
        const status = task?.status ?? 'ready';
        return <article key={agent} className={styles.desk} data-agent={agent} data-status={status}>
          <div className={styles.scene} aria-hidden="true">
            <div className={styles.halo}/>
            <div className={styles.figure}>
              <i className={styles.crown}/><i className={styles.head}/><i className={styles.torso}/>
              <i className={styles.arm}/>
            </div>
            <div className={styles.table}><i/></div>
          </div>
          <div className={styles.identity}>
            <div><h3>{t(roles[agent][0])}</h3><p>{t(roles[agent][1])}</p></div>
            {!loading && <span className={styles.state} role="status">{t(states[status])}</span>}
          </div>
          {status==='error' && <p role="alert" className={styles.error}>{t('تعذر حساب مؤشرات المهمة')}</p>}
          {task?.status==='done' && <details className={styles.result}>
            <summary>{t('افتح النتيجة')}</summary>
            {agent==='horus' && operations && matches && searches && <>
              <dl>
                {metric('الماتشات اللي بدأت',matchCount(matches.started),'جولات اللعب على السيرفر حسب توقيت أول نقلة مسجلة.')}
                {metric('بشر ضد بشر',matchCount(matches.people),'الجولات اللي كل المشاركين فيها بشر، بما فيها مباريات الفرق.')}
                {metric('بشر ضد حسابات البوتات',matchCount(matches.pool),'الجولات بين لاعب بشري وحساب بوت.')}
                {metric('بشر ضد Horus PC',matchCount(matches.pc),'الجولات بين لاعب بشري وخصم Horus PC.')}
                {metric('بوت ضد بوت',matchCount(matches.bots),'الجولات بين حسابين من البوتات.')}
                {metric('بحث انتهى من غير خصم',searchCount(searches.cancelled+searches.expired+searches.abandoned),'مجموع الإلغاءات وانتهاء المهلة والبحث اللي اتساب، حسب توقيت الإغلاق المسجل.')}
                {metric('إلغاء يدوي',searchCount(searches.cancelled),'اللاعب ألغى البحث قبل تعيين خصم.')}
                {metric('انتهاء المهلة',searchCount(searches.expired),'السيرفر سجّل انتهاء مهلة البحث بدون خصم.')}
                {metric('بحث اتساب',searchCount(searches.abandoned),'البحث اختفى من الطابور أو توقف تحديثه قبل تسجيل إلغاء أو مطابقة.')}
              </dl>
              {matches.missing>0 && <p>{t('جولات من غير توقيت لأول نقلة، خارج الإجمالي')} · {number(matches.missing)}</p>}
              <p>{t('أول توقيت متاح للأوضاع الخاصة في الفترة')} · {matches.variantSince ? date(matches.variantSince) : t(empty)}</p>
            </>}
            {agent==='anubis' && quality && <><dl>
              {metric('وسيط انتظار الضيوف',seconds(quality.wait.median),'الوقت من بدء البحث لحد تعيين الخصم، للمطابقات الناجحة فقط. نصف العينة انتظر المدة دي أو أقل.')}
              {metric('انتظار الضيوف P95',seconds(quality.wait.p95),'٩٥٪ على الأقل من العينة انتظروا المدة دي أو أقل.')}
              {metric('حجم عينة الانتظار',number(quality.wait.samples || null),'عمليات بحث الضيوف الناجحة اللي لها وقت بداية ومطابقة صالحين.')}
              {metric('تكرار نفس البوت 3 مرات متتالية',number(quality.repeats.matched && !quality.repeats.unresolved ? quality.repeats.streaks : null),'كل سلسلة من 3 مطابقات متتالية أو أكتر لنفس معرّف الضيف ونفس حساب البوت تتحسب مرة واحدة.')}
            </dl>
              {quality.repeats.unresolved>0 && <p>{t('مطابقات كمبيوتر من غير معرّف بوت مؤكد')} · {number(quality.repeats.unresolved)}</p>}
            </>}
            <p>{t('سجل البحث متاح من')} · {tracking ? date(tracking) : t(empty)}</p>
          </details>}
        </article>;
      })}
    </div>
  </section>;
}
