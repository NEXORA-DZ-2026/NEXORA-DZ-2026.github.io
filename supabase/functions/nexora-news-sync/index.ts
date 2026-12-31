import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"https://nexora-dz-2026.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8"};
const OWNER_ID="3ec455f7-810c-42db-a51c-534393ba2856";
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:cors});
async function readJsonLimited(req: Request, maxBytes: number): Promise<any> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error("BODY_TOO_LARGE");
  if (!req.body) throw new Error("INVALID_BODY");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

const clean=(s:string)=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim().slice(0,700);
const getTag=(xml:string,name:string)=>xml.match(new RegExp("<(?:[\\w.-]+:)?" + name + "\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?" + name + "\\s*>","i"))?.[1]?.trim()||"";
function allowed(raw:string){try{const u=new URL(raw);const h=u.hostname.toLowerCase();return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password&&!(h==="localhost"||h.endsWith(".localhost")||h==="127.0.0.1"||h==="::1"||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)||/^172\.(1[6-9]|2\d|3[01])\./.test(h));}catch{return false}}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const auth=req.headers.get("Authorization")||"";
 const cronToken=req.headers.get("x-nexora-cron-secret")||"";
 const admin=createClient(url,service,{auth:{persistSession:false}});
 let isCron=false;
 if(cronToken){const check=await admin.rpc("nexora_verify_news_cron_secret",{p_secret:cronToken});isCron=check.data===true;}
 if(!isCron){
  if(!auth.startsWith("Bearer "))return reply(401,{error:"Authentication required"});
  const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
  const {data:userData,error:authError}=await userClient.auth.getUser();
  if(authError||userData.user?.id!==OWNER_ID)return reply(403,{error:"Owner access only"});
 }
 let body: any;
 try { body = await readJsonLimited(req, 4096); }
 catch (error) {
  const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
  return reply(tooLarge ? 413 : 400,{error:tooLarge?"Request too large":"Invalid JSON"});
 }
 const sourceId=typeof body.source_id==="string"?body.source_id:null;
 let query=admin.from("nexora_news_sources").select("id,name,feed_url,category,is_active").eq("is_active",true);
 if(sourceId)query=query.eq("id",sourceId);
 const {data:sources,error:sourcesError}=await query.limit(30);
 if(sourcesError)return reply(500,{error:sourcesError.message});
 let imported=0,checked=0,failed=0;const errors:string[]=[];
 for(const src of sources||[]){
  checked++;
  try{
   if(!allowed(src.feed_url))throw new Error("رابط المصدر غير صالح أو غير مسموح.");
   const response=await fetch(src.feed_url,{headers:{"User-Agent":"NEXORA-NewsBot/1.0 (+https://nexora-dz-2026.github.io)","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml"},redirect:"error",signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw new Error("HTTP "+response.status);
   if(Number(response.headers.get("content-length")||0)>2000000)throw new Error("حجم الموجز أكبر من 2MB.");
   const xml=await response.text();if(xml.length>2000000)throw new Error("حجم الموجز أكبر من 2MB.");
   const blocks=[...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1\s*>/gi)].slice(0,25).map(m=>m[0]);
   const rows=[];
   for(const block of blocks){
    const title=clean(getTag(block,"title"));
    let link=getTag(block,"link");
    if(!link)link=block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i)?.[1]||"";
    link=clean(link);
    const guid=clean(getTag(block,"guid")||getTag(block,"id")||link);
    const summary=clean(getTag(block,"description")||getTag(block,"summary")||getTag(block,"content"));
    const date=clean(getTag(block,"pubDate")||getTag(block,"published")||getTag(block,"updated"));
    const image=block.match(/<(?:enclosure|media:content|media:thumbnail)\b[^>]*url=["']([^"']+)["']/i)?.[1]||block.match(/<img\b[^>]*src=["']([^"']+)["']/i)?.[1]||null;
    if(!title||!link||!/^https?:\/\//i.test(link))continue;
    rows.push({source_id:src.id,source_name:src.name,external_id:src.id+":"+(guid||link),title,summary:summary||null,article_url:link,image_url:image&&/^https?:\/\//i.test(image)?image:null,category:src.category||"عام",published_at:date&&!Number.isNaN(Date.parse(date))?new Date(date).toISOString():null,is_published:true});
   }
   if(rows.length){const {error}=await admin.from("nexora_external_news").upsert(rows,{onConflict:"external_id",ignoreDuplicates:true});if(error)throw error;imported+=rows.length;}
   await admin.from("nexora_news_sources").update({last_fetched_at:new Date().toISOString(),last_error:null,updated_at:new Date().toISOString()}).eq("id",src.id);
  }catch(e){failed++;const msg=String((e as Error)?.message||e).slice(0,300);errors.push(src.name+": "+msg);await admin.from("nexora_news_sources").update({last_fetched_at:new Date().toISOString(),last_error:msg,updated_at:new Date().toISOString()}).eq("id",src.id);}
 }
 return reply(200,{checked,imported,failed,errors});
});