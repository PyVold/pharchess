import {shareMetadata} from '../../lib/share-metadata';
import Sprint from './sprint';

export const metadata=shareMetadata('Mate Sprint • PharChess','60 seconds. Three lives. Race a friend on the same chess puzzles.','/sprint');
export default function Page(){return <Sprint/>}
