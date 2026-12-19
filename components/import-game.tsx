'use client';
import {useRef,useState} from 'react';
import {FileUp} from 'lucide-react';
import {importPgnByteLimit,importPgnGames} from '../lib/imported-pgn';
import {defaultReviewSettings} from '../lib/game-review';
import {GameReviewBoard,ReviewOptions} from './game-review';
import {useI18n} from './i18n';

type ImportedGames=ReturnType<typeof importPgnGames>;

export function ImportGame({signedIn,checking,onSignIn}:{signedIn:boolean;checking:boolean;onSignIn:()=>void}) {
 const {t,language}=useI18n();
 const [fileName,setFileName]=useState('');
 const [pgnText,setPgnText]=useState('');
 const [games,setGames]=useState<ImportedGames>([]);
 const [selected,setSelected]=useState<number|null>(null);
 const [source,setSource]=useState('');
 const [reviewing,setReviewing]=useState(false);
 const fileInput=useRef<HTMLInputElement>(null);
 const [settings,setSettings]=useState(defaultReviewSettings);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const game=selected===null?null:games[selected];
 const hasPgnText=Boolean(pgnText.trim());

 async function importPgn(read:()=>string|Promise<string>,bytes:number,name='',startSingleGame=false) {
  if (busy) return;
  setFileName(name);
  setError('');
  setGames([]);
  setSelected(null);
  if (bytes>importPgnByteLimit) {
   setError('حجم الـPGN لازم يكون ٥١٢ كيلوبايت أو أقل');
   return;
  }
  setBusy(true);
  try {
   const text=await read();
   const imported=importPgnGames(text);
   const firstGame=imported.findIndex(Boolean);
   if (firstGame===-1) {
    setError('الـPGN مفيهوش مباراة شطرنج عادي منتهية وصالحة للتحليل');
    return;
   }
   setSource(text);
   setGames(imported);
   setSelected(firstGame);
   setPgnText('');
   if (startSingleGame&&imported.length===1) setReviewing(true);
  } catch (e) {
   setError(e instanceof Error&&e.message==='الـPGN فيه أكتر من ٥٠ مباراة'
    ?e.message:'تعذر قراءة الـPGN');
  } finally {
   setBusy(false);
  }
 }

 function startAnalysis() {
  if (hasPgnText) {
   void importPgn(()=>pgnText,new Blob([pgnText]).size,'',true);
  } else if (game) {
   setReviewing(true);
  }
 }

 const fileStatus=fileName&&<p className="pgn-file-name"><bdi>{fileName}</bdi></p>;

 if (signedIn&&reviewing&&game) return <GameReviewBoard key={game.index} pgn={game.pgn} canShare={false} details={fileStatus} initialSettings={settings} startOnOpen onClose={()=>setReviewing(false)}/>;
 return <section className="platform-panel pgn-import">
  <h1>{t('حلّل مباراة من PGN')}</h1>
  <p>{t('ارفع ملف PGN أو الصق محتواه عشان تحلّل مباراة شطرنج عادي منتهية مع Stockfish.')}</p>
  {signedIn?<>
   <p>{t('تحليل مجاني بلا حدود')}</p>
   <input ref={fileInput} type="file" hidden onChange={event=>{
    const file=event.currentTarget.files?.[0];
    event.currentTarget.value='';
    if (file) void importPgn(()=>file.text(),file.size,file.name);
   }}/>
   <label className="pgn-paste">
    {t('الصق محتوى الـPGN')}
    <textarea dir="ltr" rows={5} value={pgnText} disabled={busy} spellCheck={false} autoCorrect="off" autoCapitalize="off"
     onChange={event=>{
      setPgnText(event.currentTarget.value);
      setError('');
     }}/>
   </label>
   {game&&!hasPgnText&&<button type="button" className="ghost-btn" onClick={()=>{setPgnText(source);setFileName('');setGames([]);setSelected(null);setError('')}}>{language==='ar'?'تعديل نص المباراة':language==='fr'?'Modifier le PGN':'Edit PGN'}</button>}
   <ReviewOptions settings={settings} onChange={setSettings}/>
   <div className="pgn-import-actions">
    <button type="button" className="ghost-btn" disabled={busy} onClick={()=>fileInput.current?.click()}>
     <FileUp size={18} aria-hidden="true"/>{t('اختار ملف PGN')}
    </button>
    <button type="button" className="gold-btn" disabled={busy||(!hasPgnText&&!game)} onClick={startAnalysis}>
     {t('ابدأ التحليل')}
    </button>
   </div>
   <div role="status">
    {!hasPgnText&&fileStatus}
    {busy?<p>{t('جاري قراءة الـPGN…')}</p>:!hasPgnText&&game&&<p>{t('الـPGN جاهز. اختار ماتش واضغط ابدأ التحليل.')}</p>}
   </div>
   <p className="small">{t('لحد ٥٠ مباراة · ٥١٢ كيلوبايت')}</p>
   {!hasPgnText&&!!games.length&&<ul className="pgn-game-list">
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
