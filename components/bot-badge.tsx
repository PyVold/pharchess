'use client';
import {isBotId} from '../lib/bot-identities';
import {useI18n} from './i18n';
export function BotBadge({computer=false,player}:{computer?:boolean;player?:string|null}){
 const {t}=useI18n();return computer||isBotId(player)?<img className="bot-badge" src="/icons/robot.svg" width={18} height={18} alt={t('لاعب كمبيوتر')} title={t('لاعب كمبيوتر')}/>:null;
}
