import assert from 'node:assert/strict';
import {victoryFor} from '../lib/victory.ts';
for(const result of ['white-win','black-win','draw',null])for(const color of ['w','b',null])assert.equal(victoryFor(result,color),(result==='white-win'&&color==='w')||(result==='black-win'&&color==='b'));
console.log('Passed: only the winning seat celebrates; losing seats, spectators and drawn games do not.');
