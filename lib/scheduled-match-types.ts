export const scheduledModes = {
 classic: 'شطرنج كلاسيكي',
 'secret-king': 'الملك السري',
 team: 'فاهمني؟',
} as const;
export type ScheduledMode = keyof typeof scheduledModes;
export const scheduledRoles = {
 classic: ['الأبيض', 'الأسود'],
 'secret-king': ['الأبيض', 'الأسود'],
 team: ['الأبيض · اختيار القطعة', 'الأبيض · تنفيذ النقلة', 'الأسود · اختيار القطعة', 'الأسود · تنفيذ النقلة'],
} as const;
export const scheduledTimes = [60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600];
export const validScheduledId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
export const scheduledHref = (id: string) => '/scheduled-match?id=' + id;
export type ScheduledPlayer = {pid: string; name: string; avatar?: string; rating?: number | null};
export type ScheduledStatus = 'upcoming' | 'waiting' | 'setup' | 'live' | 'finished' | 'cancelled';
export type ScheduledMatchView = {
 id: string;
 title: string;
 mode: ScheduledMode;
 startAt: number;
 seconds: number;
 increment: number;
 players: ScheduledPlayer[];
 status: ScheduledStatus;
 result: string | null;
 checked: number;
 viewer: 'guest' | 'player' | 'ready' | 'visitor';
 roomHref: string | null;
 banner: {image: string | null; start: number} | null;
 revision: string;
};
