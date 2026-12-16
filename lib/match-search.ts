export type TimeOffer={id:string;seconds:number;increment:number;expires:number;accepted:boolean};
export type SearchReply={room?:string;expired?:boolean;started?:number;offer?:TimeOffer};
export type SearchState={waiting:boolean;busy:boolean;error:string;started:number;seconds:number;increment:number;flexible:boolean;offer:TimeOffer|null};
export type MatchSearch=SearchState&{elapsed:number;start:(seconds:number,increment?:number)=>Promise<void>;setFlexible:(value:boolean)=>void;answerOffer:(accept:boolean)=>Promise<void>;cancel:()=>Promise<void>};
export class MatchSearchController{
 state:SearchState={waiting:false,busy:false,error:'',started:0,seconds:300,increment:0,flexible:true,offer:null};
 private listeners=new Set<()=>void>();private timer:ReturnType<typeof setTimeout>|undefined;private generation=0;private polling:number|null=null;private delivered=false;private running=true;
 constructor(private request:(action:string,extra?:Record<string,unknown>)=>Promise<SearchReply>,private open:(room:string)=>void){}
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn)}};
 private update(change:Partial<SearchState>){this.state={...this.state,...change};for(const fn of this.listeners)fn()}
 private schedule(){clearTimeout(this.timer);if(this.running&&this.state.waiting)this.timer=setTimeout(()=>void this.poll(),2500)}
 private async consume(data:SearchReply,generation:number){if(generation!==this.generation)return;if(data.room){if(this.delivered)return;this.delivered=true;clearTimeout(this.timer);this.update({waiting:false,error:'',offer:null});this.open(data.room);void this.request('ack',{room:data.room}).catch(()=>{})}else if(data.expired){clearTimeout(this.timer);this.update({waiting:false,offer:null,error:'مفيش لاعب متاح حاليًا. جرّب تاني أو ادعُ صاحبك.'})}else if(data.started){this.update({waiting:true,started:data.started,error:'',offer:data.offer||null})}}
 async start(seconds:number,increment=0){if(this.state.busy||this.state.waiting)return;const generation=++this.generation;this.delivered=false;this.update({busy:true,error:'',seconds,increment,offer:null,started:Date.now()});try{await this.consume(await this.request('start',{seconds,increment,flexible:this.state.flexible}),generation)}catch(error){if(generation===this.generation)this.update({error:(error as Error).message})}finally{if(generation===this.generation){this.update({busy:false});this.schedule()}}}
 setFlexible(value:boolean){if(!this.state.waiting&&!this.state.busy)this.update({flexible:value})}
 async answerOffer(accept:boolean){if(this.state.busy||!this.state.offer)return;const offer=this.state.offer.id,generation=++this.generation;this.update({busy:true,error:''});try{await this.consume(await this.request('offer-answer',{offer,accept}),generation)}catch(error){if(generation===this.generation)this.update({error:(error as Error).message})}finally{if(generation===this.generation){this.update({busy:false});this.schedule()}}}
 async cancel(){if(this.state.busy)return;const generation=++this.generation;clearTimeout(this.timer);this.update({busy:true,error:''});try{const data=await this.request('cancel');await this.consume(data,generation);if(!data.room&&generation===this.generation)this.update({waiting:false,offer:null})}catch(error){if(generation===this.generation)this.update({error:(error as Error).message})}finally{if(generation===this.generation){this.update({busy:false});this.schedule()}}}
 async poll(){if(this.polling===this.generation||this.state.busy||!this.running||!this.state.waiting)return;const generation=this.generation;this.polling=generation;try{await this.consume(await this.request('poll'),generation)}catch(error){if(generation===this.generation)this.update({error:(error as Error).message})}finally{if(this.polling===generation)this.polling=null;if(generation===this.generation)this.schedule()}}
 pause(){this.running=false;clearTimeout(this.timer)}
 resume(){this.running=true;this.schedule()}
 reset(){++this.generation;this.delivered=false;clearTimeout(this.timer);this.update({waiting:false,busy:false,error:'',started:0,offer:null})}
}
