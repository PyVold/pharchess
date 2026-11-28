export const botPrefix='pharchess-bot:';
export const botPublicPrefix='b07b0000-0000-4000-8000-';
export const isBotId=(id?:string|null)=>!!id&&(id.startsWith(botPrefix)||id.startsWith(botPublicPrefix));
export const botPlayerSql = `(s.user_id GLOB '${botPrefix}*' OR s.public_id GLOB '${botPublicPrefix}*'
 OR EXISTS(SELECT 1 FROM bot_players b WHERE b.user_id=s.user_id))`;
const first=['Adam','Omar','Youssef','Karim','Ali','Nour','Salma','Mariam','Lina','Hana'];
const last=['Hassan','Nabil','Farid','Adel','Samir','Fawzy','Kamal','Mansour','Saleh','Rashad'];
const originalBots=Array.from({length:100},(_,i)=>({
 id:botPrefix+String(i+1).padStart(3,'0'),
 publicId:botPublicPrefix+String(i+1).padStart(12,'0'),
 name:first[Math.floor(i/10)]+' '+last[i%10],
 // Stable playing strength, independent of the rating earned in games.
 strength:500+((i*37)%100)*18,
 rating:600+((i*37)%100)*16,
}));

// Added identities keep stable IDs; initialization never overwrites admin edits.
const guestNames=["ElMostafez", "ChessNM", "ElMo3allem", "KingOfCairo", "AbuElChess", "CheckYaBasha", "El3abYaNegm", "MshSahl", "ElDahya", "Matador", "MasryGamed", "ElCaptain", "ZizoChess", "7areef", "Sa7elYa3am", "MeshHaseebak", "ElQanas", "IbnElNile", "ElFannan", "MidoMoves", "BeboChess", "ElShabah", "3alaRawa2", "Shakosh", "KimoKing", "ElMoshakes", "Taktika", "AbuTaktik", "YallaChess", "ElZa3eem", "ElBrens", "SayedCheck", "ElRayes", "BasbousaChess", "FalafelKnight", "KosharyKing", "El3aqrab", "Sa7ebElKeef", "NemoChess", "OmarGambit", "KnightRider", "PixelPawn", "ChessMood", "BoardBoss", "PawnStorm", "NightOwl", "QuietMove", "LastKnight", "CoffeeChess", "LazyRook", "LuckyPawn", "CheckAgain", "BlunderProof", "FastBishop", "DeepSquare", "SilentCheck", "RookieMaster", "ChessBuddy", "DarkKnight", "MateHunter", "ThinkTwice", "TimeTrouble", "EndgameFan", "NoMercyChess", "CleverFox", "CaptainFork", "QueenQuest", "StormRook", "GoldenPawn", "NextMove", "BlitzMode", "SamyChess", "AlexMoves", "NicoChess", "LeCavalier", "PetitRoi", "EchecEtMat", "RoiDuBlitz", "FouFou", "LeTacticien", "DameDeParis", "JeanJoue", "MaximeMat", "SalutChess", "LePion", "NoirEtBlanc", "TourEiffel", "CafeDuChess", "HugoBlitz", "RemyRook", "LucasMate", "TheoMoves", "LeRapide", "PierreCheck", "AntoineChess", "JulesGambit", "LeMalin", "MatEnDeux", "BonCoup", "ChessHabibi"];
export const botIdentities=[...originalBots,...guestNames.map((name,i)=>({id:botPrefix+String(i+101).padStart(3,"0"),publicId:botPublicPrefix+String(i+101).padStart(12,"0"),name,strength:1000+(i*37%401),rating:1000+(i*37%401)}))];
