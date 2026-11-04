export const botPrefix='pharchess-bot:';
export const botPublicPrefix='b07b0000-0000-4000-8000-';
export const isBotId=(id?:string|null)=>!!id&&(id.startsWith(botPrefix)||id.startsWith(botPublicPrefix));
const first=['Adam','Omar','Youssef','Karim','Ali','Nour','Salma','Mariam','Lina','Hana'];
const last=['Hassan','Nabil','Farid','Adel','Samir','Fawzy','Kamal','Mansour','Saleh','Rashad'];
export const botIdentities=Array.from({length:100},(_,i)=>({
 id:botPrefix+String(i+1).padStart(3,'0'),
 publicId:botPublicPrefix+String(i+1).padStart(12,'0'),
 name:first[Math.floor(i/10)]+' '+last[i%10],
 // Stable playing strength, independent of the rating earned in games.
 strength:500+((i*37)%100)*18,
 rating:600+((i*37)%100)*16,
}));
