export const soundLabels={select:'لمس القطعة',move:'نقلة',capture:'أخذ قطعة',check:'كش',castle:'تبييت',promotion:'ترقية البيدق',premove:'حجز بري موف','premove-cancel':'إلغاء بري موف',invalid:'نقلة غير قانونية',start:'بداية المباراة',win:'فوز',loss:'خسارة',draw:'تعادل',end:'نهاية المباراة'} as const;
export type MoveSound=keyof typeof soundLabels;
type Strike={at:number;gain:number;pitch:number;decay:number};
const hit=(at:number,gain:number,pitch=230,decay=.018):Strike=>({at,gain,pitch,decay});
// Original, deterministic wood/plastic percussion. No third-party recordings.
export const soundProfiles:Record<MoveSound,Strike[]>={
 select:[hit(0,.12,510,.008)],move:[hit(0,.68,345,.034),hit(.009,.34,558,.018)],
 capture:[hit(0,.69,245,.044),hit(.032,.56,462,.029),hit(.047,.23,822,.014)],
 check:[hit(0,.64,330,.03),hit(.044,.54,784,.063),hit(.111,.44,1046,.076)],
 castle:[hit(0,.65,323,.032),hit(.104,.62,273,.038)],promotion:[hit(0,.3,440,.065),hit(.08,.26,660,.075),hit(.16,.24,880,.09)],
 premove:[hit(0,.16,630,.008),hit(.035,.12,840,.009)],'premove-cancel':[hit(0,.16,140,.024)],invalid:[hit(0,.23,120,.032),hit(.055,.12,95,.025)],
 start:[hit(0,.27,330,.05),hit(.11,.28,660,.07)],win:[hit(0,.3,440,.085),hit(.1,.28,550,.09),hit(.2,.28,660,.12)],
 loss:[hit(0,.25,440,.07),hit(.12,.25,330,.08),hit(.24,.22,220,.11)],draw:[hit(0,.24,440,.07),hit(.13,.22,440,.09)],end:[hit(0,.26,330,.07),hit(.12,.22,440,.09)],
};
export function renderSound(kind:MoveSound,sampleRate:number):Float32Array{
 if(!Number.isFinite(sampleRate)||sampleRate<8000||sampleRate>192000)throw Error('Invalid sample rate');
 const strikes=soundProfiles[kind],duration=Math.max(...strikes.map(h=>h.at+h.decay*7))+.015,pcm=new Float32Array(Math.ceil(sampleRate*duration));
 let seed=0x1a2b3c4d;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/2147483648-1};
 const impact=['move','capture','check','castle'].includes(kind);
 for(const h of strikes){let previous=0;const start=Math.round(h.at*sampleRate),length=Math.min(pcm.length-start,Math.ceil(h.decay*7*sampleRate));
  for(let i=0;i<length;i++){const t=i/sampleRate,n=random(),high=n-previous*.82;previous=n;const attack=1-Math.exp(-t/.0006),tail=Math.min(1,(length-i)/(sampleRate*.006));
   const wood=Math.sin(2*Math.PI*h.pitch*t)*Math.exp(-t/h.decay)*.65+Math.sin(2*Math.PI*h.pitch*2.73*t)*Math.exp(-t/(h.decay*.45))*.23;
   // A short broadband contact and inharmonic board resonance carry on phone speakers.
   const bell=kind==='check'&&h.at>0;
   const body=impact&&!bell?wood+.32*Math.sin(2*Math.PI*h.pitch*1.62*t)*Math.exp(-t/.019)
     +.21*Math.sin(2*Math.PI*h.pitch*4.22*t)*Math.exp(-t/.008):wood;
   pcm[start+i]+=h.gain*attack*tail*(body+high*Math.exp(-t/.0055)*(bell?.06:.48));
  }
 }
 let peak=0;for(const value of pcm)peak=Math.max(peak,Math.abs(value));if(peak>.88||impact&&peak>0)for(let i=0;i<pcm.length;i++)pcm[i]*=.88/peak;
 pcm[0]=0;pcm[pcm.length-1]=0;return pcm;
}
