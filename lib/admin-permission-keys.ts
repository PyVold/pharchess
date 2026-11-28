export const permissionLabels={benefits:'العضويات والأطقم والتحليلات',historic_games:'إدارة المباريات التاريخية',notifications:'إرسال إشعارات التطبيق',emails:'كتابة الإيميلات والقوالب',send_emails:'إرسال وجدولة الإيميلات',overview:'الإحصائيات',players:'عرض اللاعبين',export_players:'تصدير اللاعبين',notes:'ملحوظات اللاعبين',rename:'تعديل أسماء اللاعبين',restrict_play:'قيود اللعب',restrict_chat:'قيود الدردشة',games:'عرض المباريات',review_games:'مراجعة المباريات',cancel_games:'إلغاء المباريات',reports:'عرض البلاغات',review_reports:'إدارة البلاغات',settings:'إعدادات الموقع',backups:'النسخ الاحتياطية',audit:'سجل الإجراءات',tournaments:'إدارة البطولات'} as const;
export type AdminPermission=keyof typeof permissionLabels;
export const permissionKeys=Object.keys(permissionLabels) as AdminPermission[];
export function validPermissions(value:unknown):value is AdminPermission[]{return Array.isArray(value)&&value.every(v=>typeof v==='string'&&Object.hasOwn(permissionLabels,v))&&new Set(value).size===value.length}

export function canOpenHorusOffice(access:{owner:boolean;role?:string;permissions:AdminPermission[]}|null) {
 return !!access&&(access.owner||access.role==='admin'&&access.permissions.includes('overview'));
}
