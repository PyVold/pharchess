'use client';
import {useRef,useState} from 'react';
import {FileUp} from 'lucide-react';
import {importPgnByteLimit,importPgnGames} from '../lib/imported-pgn';
import {defaultReviewSettings} from '../lib/game-review';
import {GameReviewBoard,ReviewOptions} from './game-review';
import {useI18n} from './i18n';

type ImportedGames=ReturnType<typeof importPgnGames>;

export function ImportGame({signedIn,checking,onSignIn}:{signedIn:boolean;checking:boolean;onSignIn:()=>void}) {
 const {t}=useI18n();
 const [fileName,setFileName]=useState('');
 const [games,setGames]=useState<ImportedGames>([]);
 const [selected,setSelected]=useState<number|null>(null);
 const [reviewing,setReviewing]=useState(false);
 const fileInput=useRef<HTMLInputElement>(null);
 const [settings,setSettings]=useState(defaultReviewSettings);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const game=selected===null?null:games[selected];

 async function openFile(file:File) {
  setFileName(file.name);
  setError('');
  setGames([]);
  setSelected(null);
  if (file.size>importPgnByteLimit) {
   setError('اختار ملف PGN حجمه ٥١٢ كيلوبايت أو أقل');
   return;
  }
  setBusy(true);
  try {
   const imported=importPgnGames(await file.text());
   const count=imported.filter(Boolean).length;
   if (!count) {
    setError('الملف مفيهوش مباراة شطرنج عادي منتهية وصالحة للتحليل');
    return;
   }
   setGames(imported);
   setSelected(imported.findIndex(Boolean));
  } catch (e) {
   setError(e instanceof Error&&e.message==='الملف فيه أكتر من ٥٠ مباراة'
    ?e.message:'تعذر قراءة ملف PGN');
  } finally {
   setBusy(false);
  }
 }

 const fileStatus=fileName&&<p className="pgn-file-name"><bdi>{fileName}</bdi></p>;

 if (signedIn&&reviewing&&game) return <GameReviewBoard key={game.index} pgn={game.pgn} canShare={false} details={fileStatus} initialSettings={settings} startOnOpen onClose={()=>setReviewing(false)}/>;
 return <section className="platform-panel pgn-import">
  <h1>{t('حلّل مباراة من ملف PGN')}</h1>
  <p>{t('صدّر مباراة شطرنج عادي منتهية من موقعك أو تطبيقك بصيغة PGN، وارفعها هنا عشان تراجعها مع Stockfish.')}</p>
  {signedIn?<>
   <p>{t('تحليل مجاني بلا حدود')}</p>
   <input ref={fileInput} type="file" hidden onChange={event=>{
    const file=event.currentTarget.files?.[0];
    event.currentTarget.value='';
    if (file) void openFile(file);
   }}/>
   <ReviewOptions settings={settings} onChange={setSettings}/>
   <div className="pgn-import-actions">
    <button type="button" className="ghost-btn" disabled={busy} onClick={()=>fileInput.current?.click()}>
     <FileUp size={18} aria-hidden="true"/>{t('اختار ملف PGN')}
    </button>
    <button type="button" className="gold-btn" disabled={busy||!game} onClick={()=>setReviewing(true)}>
     {t('ابدأ التحليل')}
    </button>
   </div>
   <div role="status">
    {fileStatus}
    {busy?<p>{t('جاري قراءة ملف PGN…')}</p>:game&&<p>{t('ملف PGN جاهز. اختار ماتش واضغط ابدأ التحليل.')}</p>}
   </div>
   <p className="small">{t('لحد ٥٠ مباراة في الملف · ٥١٢ كيلوبايت')}</p>
   {!!games.length&&<ul className="pgn-game-list">
    {games.map((entry,index)=><li key={entry?.index??index}>
     {entry?<button type="button" className="ghost-btn" aria-pressed={selected===index} onClick={()=>setSelected(index)}>
      <span><bdi>{entry.white||t('الأبيض')}</bdi> × <bdi>{entry.black||t('الأسود')}</bdi></span>
      <small><bdi>{entry.result}</bdi> · {entry.moves} {t('نقلة')}</small>
     </button>:<span>{index+1}. {t('مباراة غير صالحة للتحليل')}</span>}
    </li>)}
   </ul>}
  </>:checking?<p role="status">{t('جاري التحميل…')}</p>:<>
   <p>{t('التحليل مجاني وبلا حدود لكل الأعضاء المسجّلين.')}</p>
   <button className="gold-btn" onClick={onSignIn}>{t('سجّل مجانًا')}</button>
  </>}
  {error&&<p className="error" role="alert">{t(error)}</p>}
 </section>;
}
