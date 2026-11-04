'use client';
import {useMemo} from 'react';
import {useI18n} from './i18n';
import {countryCodes,countryName,validCountry} from '../lib/countries';
export function CountryFlag({code}:{code?:string}){const {language}=useI18n();if(!code||!validCountry(code))return null;const name=countryName(code,language);return <img className="country-flag" src={'/flags/'+code.toLowerCase()+'.svg'} alt={name} title={name} width={24} height={18} loading="lazy"/>}
export function CountryPicker({value,onChange}:{value:string;onChange:(code:string)=>void}){const {t,language}=useI18n();const options=useMemo(()=>countryCodes.map(code=>({code,name:countryName(code,language)})).sort((a,b)=>a.name.localeCompare(b.name,language)),[language]);return <label className="country-picker"><span>{t('الدولة')}</span><span className="country-choice"><CountryFlag code={value}/><select aria-label={t('الدولة')} value={value} onChange={e=>onChange(e.target.value)}><option value="">{t('بدون علم')}</option>{options.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></span></label>}
