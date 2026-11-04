import seed from '../data/historic-games.json';
import {historicIdentity,type HistoricCatalog} from './historic-game-data';
export * from './historic-game-data';
export const historicKey='historic_games_v1';
// Catalogs saved before expansion knew only the original twenty bundled games.
const legacyIds=Array.from({length:20},(_,i)=>'historic-'+String(i+1).padStart(2,'0'));
export function readHistoric(raw?:string|null):HistoricCatalog{
 if(!raw)return {revision:'',games:structuredClone(seed),bundledIds:seed.map(g=>g.id)};
 const value=JSON.parse(raw) as HistoricCatalog;
 if(!value||!Array.isArray(value.games)||typeof value.revision!=='string')throw Error('Invalid historic catalog');
 const known=new Set(value.bundledIds||legacyIds),ids=new Set(value.games.map(g=>g.id)),scores=new Set(value.games.map(g=>historicIdentity(g.pgn)));
 for(const game of seed){if(!known.has(game.id)&&!ids.has(game.id)&&!scores.has(historicIdentity(game.pgn))){value.games.push(structuredClone(game));scores.add(historicIdentity(game.pgn))}}
 value.bundledIds=[...new Set([...known,...seed.map(g=>g.id)])];
 return value;
}
