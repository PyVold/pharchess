import {runBotMaintenance} from '../lib/bot-pool';
import {processEmailQueue} from '../lib/email';
import {runTournamentMaintenance} from '../lib/tournaments';
import {dailyBackup} from "../lib/backup";
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

// The database lease still coordinates isolates. Gate attempts locally so a
// burst of polling requests cannot turn into the same burst of lease writes.
let nextBotMaintenance = 0;
const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    if(env.DB&&env.BUCKET&&new URL(request.url).pathname==='/')ctx.waitUntil(dailyBackup(env.DB,env.BUCKET).catch(()=>console.error('Daily backup failed: check admin backup status')));
    if(env.DB&&/^\/api\/(game|tournaments|matchmaking)/.test(new URL(request.url).pathname))ctx.waitUntil(runTournamentMaintenance(env.DB,env));
    if(env.DB&&['/','/api/email/campaigns'].includes(new URL(request.url).pathname))ctx.waitUntil(processEmailQueue(env.DB,env));
    if(env.DB&&['/','/api/live','/api/game','/api/watch','/api/matchmaking','/api/broadcast','/api/tournaments','/api/news','/api/platform'].includes(new URL(request.url).pathname)&&Date.now()>=nextBotMaintenance){
      nextBotMaintenance=Date.now()+2000;
      ctx.waitUntil(runBotMaintenance(env.DB).catch(()=>console.error('Computer player maintenance lease unavailable')));
    }
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, async () => {
      const started=Date.now();
      try{const response=await handler.fetch(request, env, ctx);if(response.status>=500)console.error(JSON.stringify({event:'request_failed',path:new URL(request.url).pathname,status:response.status,duration:Date.now()-started}));return response}catch(error){console.error(JSON.stringify({event:'request_exception',path:new URL(request.url).pathname}));throw error}
    });
  },
};

export default worker;
