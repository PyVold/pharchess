import {useId} from 'react';
// Individual silhouettes keep extraction fringes outside the rendered sculptures.
const shapes={
 r:'M196 618 L196 580 L207 570 L211 546 L227 537 L230 514 L238 508 L265 141 L256 129 L256 50 L302 50 L303 82 L353 82 L354 48 L422 48 L424 82 L475 82 L476 50 L523 50 L523 129 L514 141 L545 508 L558 517 L562 539 L576 548 L583 574 L585 618 Q391 630 196 618Z',
 p:'M801 623 L800 582 L811 571 L809 546 L820 528 L821 501 Q792 495 780 466 Q770 439 778 410 Q770 372 788 340 Q807 301 838 299 Q859 299 882 322 Q910 315 933 323 Q958 294 981 299 Q1015 300 1033 337 Q1048 368 1040 402 Q1053 443 1031 478 Q1021 494 1005 498 L1005 520 L1017 540 L1020 568 L1029 582 L1029 623 Q914 632 801 623Z',
};
export function EgyptianRookPawn({type,color}:{type:'r'|'p';color:string}){
 const id='royal-v3-'+useId().replace(/:/g,''),black=color==='b',transform=black?(type==='r'?'translate(0 610)':'translate(-1 598)'):undefined;
 const box=type==='r'?[188,38,406,596]:[765,286,286,350],offset=black?(type==='r'?610:598):0;
 return <svg className="piece-egyptian piece-egyptian-v3" viewBox={`${box[0]} ${box[1]+offset} ${box[2]} ${box[3]}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><clipPath id={id}><path d={shapes[type]} transform={transform}/></clipPath></defs><image href="/pieces/egyptian-rook-pawn-v3.png" width="1254" height="1254" clipPath={`url(#${id})`}/></svg>;
}
