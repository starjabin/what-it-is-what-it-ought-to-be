declare const Deno: { env: { get(name:string): string | undefined }; serve(handler:(request:Request)=>Response|Promise<Response>):void };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowedEvents = ["authorized","reserved","dispatch","blocked","completed","failed"];
const allowedReasons = ["none","scope","firewall","policy","allowance","provider","persistence"];
function decodeClaims(token: string): Record<string,unknown> {
  const part=token.split(".")[1];
  if(!part)throw new Error("Invalid JWT");
  const raw=atob(part.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(part.length/4)*4,"="));
  return JSON.parse(raw);
}
function validUuid(value:unknown):value is string{return typeof value==="string"&&uuid.test(value);}
function validText(value:unknown,max=200):value is string{return typeof value==="string"&&value.length>0&&value.length<=max;}
function parseArgs(action:string,raw:unknown,actorId:string):{name:string;args:Record<string,unknown>}{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Invalid action arguments");
 const a=raw as Record<string,unknown>;
 const id=(key:string)=>{if(!validUuid(a[key]))throw new Error("Invalid transaction reference");return a[key] as string};
 const text=(key:string,max=200)=>{if(!validText(a[key],max))throw new Error("Invalid transaction value");return a[key] as string};
 const ids=(key:string)=>{const v=a[key];if(!Array.isArray(v)||v.length<1||v.length>100||!v.every(validUuid))throw new Error("Invalid source reference list");return v as string[]};
 switch(action){
  case "reserve_controlled_ai":
   if(!Number.isInteger(a.p_attempts)||Number(a.p_attempts)<1||Number(a.p_attempts)>8)throw new Error("Invalid attempt allowance");
   return {name:action,args:{p_contract:id("p_contract"),p_actor:actorId,p_request:id("p_request"),p_attempts:a.p_attempts}};
  case "consume_controlled_ai":
   return {name:action,args:{p_job:id("p_job"),p_actor:actorId,p_provider:text("p_provider",100),p_model:text("p_model",100)}};
  case "fail_controlled_ai":
   return {name:action,args:{p_job:id("p_job"),p_actor:actorId}};
  case "finish_controlled_ai":{
   const proposal=a.p_proposal;
   const trace=a.p_review_trace;
   if(!proposal||typeof proposal!=="object"||Array.isArray(proposal)||JSON.stringify(proposal).length>48000||!trace||typeof trace!=="object"||Array.isArray(trace)||JSON.stringify(trace).length>24000)throw new Error("Invalid gap proposal or review trace");
   return {name:action,args:{p_job:id("p_job"),p_actor:actorId,p_provider:text("p_provider",100),p_model:text("p_model",100),p_response_id:text("p_response_id",200),p_proposal:proposal,p_review_trace:trace,p_evidence:ids("p_evidence"),p_obligations:ids("p_obligations")}};
  }
  case "append_controlled_ai_event":
   if(!allowedEvents.includes(String(a.p_event))||!allowedReasons.includes(String(a.p_reason)))throw new Error("Invalid security event");
   return {name:action,args:{p_org:id("p_org"),p_actor:actorId,p_request:id("p_request"),p_event:a.p_event,p_reason:a.p_reason}};
  default: throw new Error("Unsupported transaction operation");
 }
}
Deno.serve(async (request:Request)=>{
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 const url=Deno.env.get("SUPABASE_URL")||"";
 const publishables=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
 const publishable=publishables.default||Deno.env.get("SUPABASE_ANON_KEY")||"";
 const secrets=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
 const serviceKey=secrets.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
 if(!url||!publishable||!serviceKey)return json({error:"Staging transaction gateway is not configured"},503);
 const auth=request.headers.get("authorization")||"";
 const token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"Authentication required"},401);
 let claims:Record<string,unknown>;
 try{claims=decodeClaims(token)}catch{return json({error:"Invalid authentication token"},401)}
 if(claims.role!=="authenticated"||claims.aal!=="aal2"||!validUuid(claims.sub))return json({error:"AAL2 authentication required"},403);
 try{
  const verified=await fetch(url+"/auth/v1/user",{headers:{apikey:publishable,Authorization:"Bearer "+token}});
  if(!verified.ok)return json({error:"Authentication verification failed"},401);
  const user=await verified.json();
  if(user.id!==claims.sub)return json({error:"Authentication subject mismatch"},403);
  const length=request.headers.get("content-length");
  if(length&&(!/^\d+$/.test(length)||Number(length)>65536))return json({error:"Request too large"},413);
  const raw=await request.text();
  if(raw.length>65536)return json({error:"Request too large"},413);
  const body=JSON.parse(raw);
  if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).sort().join("|")!=="action|args"||typeof body.action!=="string")return json({error:"Invalid gateway request"},400);
  const operation=parseArgs(body.action,body.args,user.id);
  const headers:Record<string,string>={apikey:serviceKey,"Content-Type":"application/json"};
  if(!serviceKey.startsWith("sb_secret_"))headers.Authorization="Bearer "+serviceKey;
  const response=await fetch(url+"/rest/v1/rpc/"+operation.name,{method:"POST",headers,body:JSON.stringify(operation.args)});
  const responseText=await response.text();
  if(!response.ok)return json({data:null,error:{message:"Database transaction denied"}});
  let data:unknown=null;
  try{data=responseText?JSON.parse(responseText):null}catch{return json({data:null,error:{message:"Database response invalid"}})}
  return json({data,error:null});
 }catch{
  return json({data:null,error:{message:"Controlled transaction gateway failed"}},503);
 }
});
