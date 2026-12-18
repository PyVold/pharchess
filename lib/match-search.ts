export type TimeOffer={id:string;seconds:number;increment:number;expires:number;accepted:boolean};
export type SearchReply={remainingMs?:number;room?:string;expired?:boolean;started?:number;offer?:TimeOffer};
export type SearchState={waiting:boolean;busy:boolean;error:string;started:number;seconds:number;increment:number;flexible:boolean;offer:TimeOffer|null};
export type MatchSearch=SearchState&{elapsed:number;start:(seconds:number,increment?:number)=>Promise<void>;setFlexible:(value:boolean)=>void;answerOffer:(accept:boolean)=>Promise<void>;cancel:()=>Promise<void>};
export class MatchSearchController{
 state:SearchState={waiting:false,busy:false,error:'',started:0,seconds:300,increment:0,flexible:true,offer:null};
 private listeners=new Set<()=>void>();private timer:ReturnType<typeof setTimeout>|undefined;private generation=0;private polling:number|null=null;private delivered=false;private running=true;
 constructor(private request:(action:string,extra?:Record<string,unknown>)=>Promise<SearchReply>,private open:(room:string)=>void){}
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn)}};
 private update(change:Partial<SearchState>){this.state={...this.state,...change};for(const fn of this.listeners)fn()}
 private deadline=0;
 private failures=0;
 private schedule(){
  clearTimeout(this.timer);
  if(!this.running||!this.state.waiting)return;
  const remaining=this.deadline-Date.now();
  const interval=this.failures===1?750:2500;
  const delay=remaining>0?Math.min(interval,remaining):interval;
  this.timer=setTimeout(()=>void this.poll(),delay);
 }
 private report(error:unknown){
  const e=error as Error&{retryable?:boolean};
  if(this.state.waiting&&e.retryable&&++this.failures<4)return;
  this.update({error:e.message});
 }
 private async consume(data:SearchReply,generation:number){if(generation!==this.generation)return;this.failures=0;if(data.room){if(this.delivered)return;this.delivered=true;clearTimeout(this.timer);this.update({waiting:false,error:'',offer:null});this.open(data.room);void this.request('ack',{room:data.room}).catch(()=>{})}else if(data.expired){clearTimeout(this.timer);this.update({waiting:false,offer:null,error:'مفيش لاعب متاح حاليًا. جرّب تاني أو ادعُ صاحبك.'})}else if(data.started){this.deadline=data.remainingMs===undefined?data.started+10000:data.remainingMs>0?Date.now()+Math.max(100,data.remainingMs):0;this.update({waiting:true,started:data.started,error:'',offer:data.offer||null})}}
 async start(seconds:number,increment=0){if(this.state.busy||this.state.waiting)return;const generation=++this.generation;this.delivered=false;this.failures=0;this.update({busy:true,error:'',seconds,increment,offer:null,started:Date.now()});try{await this.consume(await this.request('start',{seconds,increment,flexible:this.state.flexible}),generation)}catch(error){if(generation===this.generation)this.report(error)}finally{if(generation===this.generation){this.update({busy:false});this.schedule()}}}
 setFlexible(value:boolean){if(!this.state.waiting&&!this.state.busy)this.update({flexible:value})}
 async answerOffer(accept:boolean){if(this.state.busy||!this.state.offer)return;const offer=this.state.offer.id,generation=++this.generation;this.update({busy:true,error:''});try{await this.consume(await this.request('offer-answer',{offer,accept}),generation)}catch(error){if(generation===this.generation)this.report(error)}finally{if(generation===this.generation){this.update({busy:false});this.schedule()}}}
 async cancel(){if(this.state.busy)return;const generation=++this.generation;clearTimeout(this.timer);this.update({busy:true,error:''});try{const data=await this.request('cancel');await this.consume(data,generation);if(!data.room&&generation===this.generation)this.update({waiting:false,offer:null})}catch(error){if(generation===this.generation)this.update({error:(error as Error).message})}finally{if(generation===this.generation){this.update({busy:false});this.schedule()}}}
 async poll(){if(this.polling===this.generation||this.state.busy||!this.running||!this.state.waiting)return;const generation=this.generation;this.polling=generation;try{await this.consume(await this.request('poll'),generation)}catch(error){if(generation===this.generation)this.report(error)}finally{if(this.polling===generation)this.polling=null;if(generation===this.generation)this.schedule()}}
 pause(){this.running=false;clearTimeout(this.timer)}
 resume(){this.running=true;this.schedule()}
 reset(){++this.generation;this.delivered=false;clearTimeout(this.timer);this.update({waiting:false,busy:false,error:'',started:0,offer:null})}
}
