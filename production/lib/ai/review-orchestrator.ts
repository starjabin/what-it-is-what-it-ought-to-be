/** Bounded staging-only orchestration. Every provider result is schema-checked and source-ID scoped. */
export type Role = "evidence" | "contract" | "gap-risk" | "quality";
export type RecordRef = { id: string; text: string };
export type GapProposal = {
  what_is:string; what_ought_to_be:string; why:string; gap:string; impact:string; action:string;
  owner:string; deadline:string; status:"Under Review"; severity:"Critical"|"High"|"Medium"|"Low"|"Informational";
  confidence:"High"|"Medium"|"Low"; missing_information:string[];
};
export type Review = { summary: string; evidenceIds: string[]; obligationIds: string[]; missing: string[]; proposal?:GapProposal; validationPassed?:boolean; responseId?:string|null };
export type Task = { role: Role; objective:string; evidence: readonly RecordRef[]; obligations: readonly RecordRef[]; prior: readonly Review[]; maxOutputTokens: number; signal: AbortSignal };
export type Runner = (task: Task) => Promise<unknown>;
const MAX_BYTES = 48000;
const MAX_OUTPUT = 1100;
const MAX_CALLS = 4;
const validText = (v: unknown, max=3000): v is string => typeof v === "string" && v.length <= max;
function refs(value: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(value) || value.length > 100 || value.some(id => typeof id !== "string" || !allowed.has(id))) throw new Error("Invalid scoped reference");
  return [...new Set<string>(value)];
}
function proposal(value:unknown):GapProposal{
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Missing structured gap proposal");
 const p=value as Record<string,unknown>;
 const keys=["what_is","what_ought_to_be","why","gap","impact","action","owner","deadline","status","severity","confidence","missing_information"];
 if(Object.keys(p).sort().join("|")!==keys.sort().join("|"))throw new Error("Invalid proposal shape");
 for(const k of ["what_is","what_ought_to_be","why","gap","impact","action","owner","deadline"])if(!validText(p[k],k==="deadline"?10:3000)||(k!=="deadline"&&!String(p[k]).trim()))throw new Error("Invalid proposal field");
 if(p.status!=="Under Review"||!["Critical","High","Medium","Low","Informational"].includes(String(p.severity))||!["High","Medium","Low"].includes(String(p.confidence)))throw new Error("Invalid proposal classification");
 if(!Array.isArray(p.missing_information)||p.missing_information.length>20||!p.missing_information.every(x=>validText(x,500)))throw new Error("Invalid missing-information list");
 if(p.deadline!==""&&!/^\d{4}-\d{2}-\d{2}$/.test(String(p.deadline)))throw new Error("Deadline must be an evidenced ISO date or empty");
 return p as GapProposal;
}
function validate(value: unknown, e: Set<string>, o: Set<string>, role:Role): Review {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid specialist result");
  const v = value as Record<string, unknown>;
  const expected=["summary","evidenceIds","obligationIds","missing",...(role==="gap-risk"?["proposal"]:[]),...(role==="quality"?["validationPassed"]:[])];
  if(Object.keys(v).filter(k=>k!=="responseId").sort().join("|")!==expected.sort().join("|"))throw new Error("Invalid specialist result shape");
  if (!validText(v.summary) || !v.summary.trim() || !Array.isArray(v.missing) || v.missing.length > 20 || !v.missing.every(x=>validText(x,500))) throw new Error("Invalid specialist result");
  if(v.responseId!==undefined&&v.responseId!==null&&!validText(v.responseId,200))throw new Error("Invalid provider response reference");
  const result:Review={ summary: v.summary, evidenceIds: refs(v.evidenceIds, e), obligationIds: refs(v.obligationIds, o), missing: v.missing };
  if(role==="gap-risk")result.proposal=proposal(v.proposal);
  if(role==="quality"){if(typeof v.validationPassed!=="boolean")throw new Error("Quality validation decision required");result.validationPassed=v.validationPassed;}
  if(v.responseId)result.responseId=v.responseId as string;
  return result;
}
export async function executeReview(input: { evidence: readonly RecordRef[]; obligations: readonly RecordRef[]; objective?:string }, runner: Runner, timeoutMs = 20000) {
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new Error("Invalid timeout");
  const evidence = input.evidence.map(r => ({id:r.id,text:r.text}));
  const obligations = input.obligations.map(r => ({id:r.id,text:r.text}));
  const objective=(input.objective||"Identify material discrepancies between observed evidence and reviewed contractual obligations.").trim().slice(0,600);
  if (!evidence.length || !obligations.length || new TextEncoder().encode(JSON.stringify({evidence, obligations, objective})).length > MAX_BYTES) throw new Error("Missing or oversized review input");
  const e = new Set(evidence.map(r=>r.id)), o = new Set(obligations.map(r=>r.id));
  if (e.size !== evidence.length || o.size !== obligations.length || [...e,...o].some(id=>!id.trim())) throw new Error("Duplicate or blank source IDs");
  let calls = 0;
  async function step(role: Role, prior: readonly Review[]): Promise<Review> {
    if (++calls > MAX_CALLS) throw new Error("Call cap exceeded");
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        Promise.resolve().then(()=>runner({role, objective, evidence: structuredClone(evidence), obligations: structuredClone(obligations), prior: structuredClone(prior), maxOutputTokens:MAX_OUTPUT, signal:controller.signal})),
        new Promise<never>((_, reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("Specialist timeout"));},timeoutMs)})
      ]);
      return validate(result,e,o,role);
    } finally { if (timer !== undefined) clearTimeout(timer); }
  }
  const initial = await Promise.allSettled([step("evidence", []), step("contract", [])]);
  if (initial[0].status !== "fulfilled" || initial[1].status !== "fulfilled") throw new Error("Specialist review incomplete");
  const first = [initial[0].value, initial[1].value];
  const gap = await step("gap-risk", first);
  const quality = await step("quality", [...first,gap]);
  const grounded = Boolean(gap.proposal) && quality.validationPassed === true && gap.evidenceIds.length > 0 && gap.obligationIds.length > 0 && quality.evidenceIds.length > 0 && quality.obligationIds.length > 0;
  return { status: "Under Review" as const, calls, grounded, proposal:gap.proposal??null, responseId:gap.responseId??null, reviews: { evidence:first[0], contract:first[1], gap, quality } };
}
