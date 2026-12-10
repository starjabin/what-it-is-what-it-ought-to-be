import test from "node:test";
import assert from "node:assert/strict";
import {createOpenAIReviewRunnerWithClient} from "../lib/ai/openai-review-runner.ts";

const output={summary:"Candidate discrepancy",evidenceIds:["e1"],obligationIds:["o1"],missing:[]};
const task={role:"evidence",evidence:[{id:"e1",text:"Observed 650 mm"}],obligations:[{id:"o1",text:"800 mm required"}],prior:[],maxOutputTokens:700,signal:new AbortController().signal};

test("provider adapter is raw: model policy then exactly one provider call, no hidden debit",async()=>{
 const events=[];
 const client={responses:{create:async(body,options)=>{
  events.push("provider");
  assert.equal(body.store,false);
  assert.equal(body.model,"approved-test-model");
  assert.equal(options.signal,task.signal);
  return {status:"completed",output_text:JSON.stringify(output)};
 }}};
 const runner=createOpenAIReviewRunnerWithClient("approved-test-model",client,model=>events.push("policy:"+model));
 assert.deepEqual(events,["policy:approved-test-model"]);
 assert.deepEqual(await runner(task),output);
 assert.deepEqual(events,["policy:approved-test-model","policy:approved-test-model","provider"]);
});

test("model policy denial prevents provider invocation",async()=>{
 let calls=0;
 const client={responses:{create:async()=>{calls++;return {status:"completed",output_text:JSON.stringify(output)}}}};
 assert.throws(()=>createOpenAIReviewRunnerWithClient("unapproved-model",client,()=>{throw Error("model not approved")}),/model not approved/);
 assert.equal(calls,0);
});

test("aborted task is rejected before provider invocation",async()=>{
 let calls=0;
 const client={responses:{create:async()=>{calls++;return {status:"completed",output_text:JSON.stringify(output)}}}};
 const runner=createOpenAIReviewRunnerWithClient("approved-test-model",client,()=>{});
 const controller=new AbortController();controller.abort();
 await assert.rejects(runner({...task,signal:controller.signal}));
 assert.equal(calls,0);
});

test("incomplete provider response is not accepted as a review",async()=>{
 const client={responses:{create:async()=>({status:"incomplete",output_text:null})}};
 const runner=createOpenAIReviewRunnerWithClient("approved-test-model",client,()=>{});
 await assert.rejects(runner(task),/Incomplete provider response/);
});
