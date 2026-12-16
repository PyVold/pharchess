import {Landmark,ChartNoAxesColumn,Home, LayoutGrid, MonitorPlay, Flame, Trophy, GraduationCap, Users, Settings, History, SlidersHorizontal, UserRound, FileUp, MessageSquare} from 'lucide-react';

export const primaryNavigation = [
 ['home','الصفحة الرئيسية',Home],
 ['play','العب دلوقتي',LayoutGrid],
 ['live','شاهد مباشر',MonitorPlay],
 ['lobby','ساحة التحديات',Flame],
 ['tournaments','البطولات',Trophy],
 ['training','تدريب',GraduationCap],
 ['friends','الأصدقاء',Users],
 ['messages','الرسائل',MessageSquare],
 ['settings','إعدادات اللعب',Settings],
] as const;

export const secondaryNavigation = [
 ['classics','مباريات تاريخية',Landmark],
 ['custom','تشكيلة خاصة',SlidersHorizontal],
 ['history','مبارياتك',History],
 ['import-game','حلّل مباراة من PGN',FileUp],
 ['ratings','التصنيف',ChartNoAxesColumn],
 ['profile','بروفايلي',UserRound],
] as const;

const destinations=[...primaryNavigation,...secondaryNavigation];
const navGroups=[
 ['اللعب',['home','play','lobby','tournaments','live']],
 ['المجتمع',['friends','messages','ratings']],
 ['التدريب والتحليل',['training','history','import-game','classics','custom']],
 ['الحساب',['profile','settings']],
] as const;
export const navigationGroups=navGroups.map(([title,keys])=>({
 title,items:keys.map(key=>destinations.find(([id])=>id===key)!)
}));
