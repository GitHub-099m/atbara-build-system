import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const serviceKey = keys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const bridgeToken = Deno.env.get("ATBARA_BRIDGE_TOKEN");
const LEASE_MINUTES = 10;

function equal(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (!x.length || x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

Deno.serve(async (req: Request) => {
  const headers = {
    "Access-Control-Allow-Origin": "https://atbara-build-system-web.netlify.app",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-bridge-token",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({error:"method_not_allowed"}), {status:405,headers});
  if (!bridgeToken) return new Response(JSON.stringify({error:"bridge_secret_not_configured"}), {status:503,headers});
  const supplied = req.headers.get("x-bridge-token") ?? "";
  if (!supplied || !equal(supplied.trim(), bridgeToken.trim())) {
    return new Response(JSON.stringify({error:"unauthorized"}), {status:401,headers});
  }
  if (!serviceKey) return new Response(JSON.stringify({error:"database_service_key_missing"}), {status:503,headers});
  const supabase = createClient(url, serviceKey, {auth:{persistSession:false,autoRefreshToken:false}});
  try {
    const body = await req.json();
    if (body.action === "claim") {
      const staleBefore = new Date(Date.now() - LEASE_MINUTES * 60 * 1000).toISOString();
      const {error:recoveryError} = await supabase.from("atbara_bridge_commands")
        .update({status:"pending",claimed_at:null})
        .eq("status","running").lt("claimed_at",staleBefore);
      if (recoveryError) throw recoveryError;

      const {data,error} = await supabase.from("atbara_bridge_commands")
        .select("id,command,payload").eq("status","pending")
        .order("created_at",{ascending:true}).limit(1).maybeSingle();
      if (error) throw error;
      if (!data) return new Response(JSON.stringify({command:null}),{headers});
      const {data:claimed,error:claimError} = await supabase.from("atbara_bridge_commands")
        .update({status:"running",claimed_at:new Date().toISOString()})
        .eq("id",data.id).eq("status","pending")
        .select("id,command,payload").maybeSingle();
      if (claimError) throw claimError;
      return new Response(JSON.stringify({command:claimed ?? null}),{headers});
    }
    if (body.action === "complete") {
      if (typeof body.id !== "string" ||
          !["completed","failed"].includes(body.status) ||
          typeof body.result !== "string" || body.result.length > 10000) {
        return new Response(JSON.stringify({error:"invalid_payload"}),{status:400,headers});
      }
      const {data,error} = await supabase.from("atbara_bridge_commands")
        .update({status:body.status,result:body.result,completed_at:new Date().toISOString(),claimed_at:null})
        .eq("id",body.id).eq("status","running").select("id").maybeSingle();
      if (error) throw error;
      if (data) return new Response(JSON.stringify({ok:true}),{headers});

      const {data:existing,error:lookupError} = await supabase.from("atbara_bridge_commands")
        .select("status,result").eq("id",body.id).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing && existing.status === body.status && existing.result === body.result) {
        return new Response(JSON.stringify({ok:true,alreadyCompleted:true}),{headers});
      }
      return new Response(JSON.stringify({error:"command_not_running"}),{status:409,headers});
    }
    return new Response(JSON.stringify({error:"invalid_action"}),{status:400,headers});
  } catch (_e) {
    return new Response(JSON.stringify({error:"request_failed"}),{status:500,headers});
  }
});
