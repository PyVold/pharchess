import {Home, LayoutGrid, MonitorPlay, Flame, Trophy, GraduationCap, Users, Settings, History, SlidersHorizontal, UserRound, FileUp, MessageSquare} from 'lucide-react';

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
 ['classics','مباريات تاريخية',History],
 ['custom','تشكيلة خاصة',SlidersHorizontal],
 ['history','مبارياتك',History],
 ['import-game','حلّل مباراة من ملف PGN',FileUp],
 ['ratings','التصنيف',Trophy],
 ['profile','بروفايلي',UserRound],
] as const;
