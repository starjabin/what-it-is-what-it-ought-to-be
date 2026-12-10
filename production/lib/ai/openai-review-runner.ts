import OpenAI from "openai";
import {requireConfiguredModel} from "../security/trusted-registry";
import type {Runner} from "./review-orchestrator";
import {createReviewProviderRunner,type ReviewProviderClient} from "./review-provider-adapter";

/** Raw provider adapter: controlledReview alone reserves and debits every specialist attempt. */
export function createOpenAIReviewRunner(apiKey:string,model:string):Runner{
 if(!apiKey||!model.trim())throw Error("Explicit provider configuration required");
 const client=new OpenAI({apiKey,maxRetries:0,timeout:30000});
 return createReviewProviderRunner(model,client as unknown as ReviewProviderClient,value=>requireConfiguredModel(value,"contract-review"));
}
