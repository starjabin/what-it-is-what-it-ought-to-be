import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {verifiedMfaSubject} from "@/lib/security/session-scope";
import {requireConfiguredModel} from "@/lib/security/trusted-registry";

export const runtime="nodejs";
export const maxDuration=10;

/** Configuration readiness only; never makes an unmetered provider call. */
export async function GET(){
 const supabase=await createClient();
 if(!supabase)return NextResponse.json({ok:false,status:"unconfigured",code:"AUTH_UNAVAILABLE"},{status:503});
 const {data:claims,error}=await supabase.auth.getClaims();
 if(error||!claims?.claims)return NextResponse.json({ok:false,status:"unauthenticated"},{status:401});
 if(!verifiedMfaSubject(claims.claims))return NextResponse.json({ok:false,status:"mfa_required",code:"AAL2_REQUIRED"},{status:403});
 if(process.env.GAP_AI_ENVIRONMENT!=="staging"||process.env.GAP_AI_EXECUTION_ENABLED!=="true"||process.env.GAP_AI_EMERGENCY_STOP!=="false")
  return NextResponse.json({ok:false,status:"security_hold",code:"AI_SECURITY_HOLD"},{status:503});
 if(!process.env.OPENAI_API_KEY)return NextResponse.json({ok:false,status:"provider_unconfigured",code:"AI_NOT_CONFIGURED"},{status:503});
 const model=process.env.GAP_AI_MODEL||"gpt-6.1-sol";
 try{requireConfiguredModel(model,"contract-review");}
 catch{return NextResponse.json({ok:false,status:"model_not_approved",code:"AI_MODEL_NOT_APPROVED"},{status:503});}
 return NextResponse.json({ok:true,status:"configured",model});
}
