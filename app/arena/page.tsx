import {shareMetadata} from '../../lib/share-metadata';
import Arena from './arena';
export const metadata=shareMetadata('PharChess | Weekly League & Brilliant Moves','Try the move, vote for your favourite and follow the weekly league.','/arena');
export default function Page(){return <Arena/>}
