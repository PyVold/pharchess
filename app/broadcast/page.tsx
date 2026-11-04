import {BroadcastStudio} from '../../components/broadcast-studio';
export const dynamic='force-dynamic';
// The egress browser captures this page directly, including translation prompts.
export const metadata={title:'PharChess Broadcast Studio',robots:{index:false,follow:false},referrer:'no-referrer',other:{google:'notranslate'}};
export default function BroadcastPage(){return <div translate="no" className="notranslate"><BroadcastStudio/></div>}
