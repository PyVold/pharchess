import assert from 'node:assert/strict';
import {toggleAnnotation,squareAt,center,arrowPath} from '../lib/annotations.ts';
const rect={left:10,top:20,width:800,height:800};
assert.equal(squareAt(60,70,rect,false),'a8');assert.equal(squareAt(60,70,rect,true),'h1');assert.equal(squareAt(860,70,rect,false),null);assert.equal(squareAt(9,70,rect,false),null);
const arrow={from:'e2',to:'e4',color:'#e8b34f'};let items=toggleAnnotation([],arrow);assert.deepEqual(items,[arrow]);assert.deepEqual(toggleAnnotation(items,arrow),[]);assert.equal(toggleAnnotation(items,{...arrow,to:'z9'}),items);
assert.deepEqual(center('e2',false),{x:450,y:650});assert.deepEqual(center('e2',true),{x:350,y:150});assert.equal(arrowPath(arrow,false),'M450,650 L450,450');assert.equal(arrowPath({from:'g1',to:'f3',color:'gold'},false),'M650,750 L650,550 L550,550');
const circle={...arrow,to:'e2'};assert.equal(toggleAnnotation([],circle).length,1);
for(let i=0;i<50;i++)items=toggleAnnotation(items,{from:'a1',to:'b2',color:String(i)});assert.equal(items.length,32);
console.log('PASS: planning coordinate mapping, flipped board, outside release, annotation toggling, circle, knight path and bounded marks.');
