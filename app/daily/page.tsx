import {shareMetadata} from '../../lib/share-metadata';
import Challenge from './challenge';

export const metadata=shareMetadata('Daily Mate • PharChess','Three mates in one. Find all three and challenge a friend.','/daily');
export default function Daily(){return <Challenge/>}
