import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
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

async function hash(v:string){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  let b: any;
  try { b = await readJsonLimited(req, 16_384); }
  catch (error) {
    const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
    return reply({error:tooLarge?"Request too large":"Invalid request"},tooLarge?413:400);
  }
  const phone=String(b?.phone||"").trim();const password=String(b?.password||"");
  if(!/^[+][1-9][0-9]{6,14}$/.test(phone))return reply({error:"أدخل رقم الهاتف بصيغة دولية صحيحة، مثل +213..."},400);
  if(password.length<6||password.length>128)return reply({error:"كلمة المرور يجب أن تتكون من 6 أحرف على الأقل."},400);
  const url=Deno.env.get("SUPABASE_URL");const pub=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default;const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
  if(!url||!pub||!secret)return reply({error:"Server configuration incomplete"},500);
  const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const [ph,ih]=await Promise.all([hash(phone+":"+secret),hash(ip+":"+secret)]);
  const {data:allowed,error:rateError}=await admin.rpc("nexora_allow_phone_signup",{p_phone_hash:ph,p_ip_hash:ih});
  if(rateError)throw rateError;if(allowed!==true)return reply({error:"محاولات التسجيل كثيرة. انتظر قليلاً ثم حاول مجدداً."},429);
  const {data:created,error:createError}=await admin.auth.admin.createUser({phone,password,phone_confirm:true,app_metadata:{nexora_verified:false},user_metadata:{signup_method:"phone",signup_pending_verification:true}});
  if(createError||!created?.user){const duplicate=createError?.status===422||String(createError?.code||"").toLowerCase().includes("phone_exists")||String(createError?.message||"").toLowerCase().includes("phone number already registered");if(duplicate)return reply({error:"لا يمكن استخدام هذا الرقم للتسجيل حالياً. إذا كان الرقم ملكك ولم تنشئ به حساباً، تواصل مع دعم NEXORA للتحقق من ملكيته بأمان. لن نحذف أو نغيّر أي حساب تلقائياً."},409);return reply({error:"تعذر إنشاء الحساب بهذا الرقم. تحقق من صحة الرقم وحاول لاحقاً."},409);}
  const client=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:signed,error:signError}=await client.auth.signInWithPassword({phone,password});
  if(signError||!signed?.session)return reply({error:"تم إنشاء الحساب لكن تعذر فتح جلسة التأكيد. تواصل مع دعم NEXORA."},500);
  return reply({ok:true,user:{id:signed.user.id,phone:signed.user.phone,app_metadata:signed.user.app_metadata},session:{access_token:signed.session.access_token,refresh_token:signed.session.refresh_token,expires_in:signed.session.expires_in,token_type:signed.session.token_type}});
 }catch(e){console.error("NEXORA phone signup:",e);return reply({error:"تعذر إنشاء الحساب حالياً. حاول لاحقاً."},500);}
});