// Public NotMeter 60s snapshots only. No client game files or production writes.
const hex = async (data: BufferSource) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)), b=>b.toString(16).padStart(2,"0")).join("");
const tables = Deno.env.get("SUPABASE_URL")+"/rest/v1/scorpion_dps_";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const headers = {apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"};
const answer = (status:number,message:string)=>Response.json({message},{status});
Deno.serve(async req=>{
  const ticket=req.headers.get("x-ticket")||"";
  if(req.method!=="POST"||!/^[a-f0-9]{64}$/.test(ticket))return answer(403,"ticket");
  let stage="auth";
  try{
    const id=await hex(new TextEncoder().encode(ticket));
    const auth=await fetch(tables+"dispatch?ticket_hash=eq."+id+"&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&select=ticket_hash",{
      method:"DELETE",headers:{...headers,Prefer:"return=representation"}});
    if(!auth.ok)return answer(502,"auth "+auth.status);
    if((await auth.json()).length!==1)return answer(403,"expired");
    const {ref}=await req.json();
    if(typeof ref!=="string"||!/^(main|[0-9a-f]{40})$/.test(ref))return answer(400,"ref");
    const root="https://raw.githubusercontent.com/Not4You-Dev/NotMeter-Web-CP-Cache/"+ref+"/data/";
    const download=async(path:string)=>{
      stage=path;
      const response=await fetch(root+path,{signal:AbortSignal.timeout(22000),redirect:"error"});
      if(!response.ok){stage+=" "+response.status;throw Error()}
      const raw=await response.arrayBuffer();
      if(raw.byteLength>16000000)throw Error();
      return raw;
    };
    const decode=async(raw:ArrayBuffer)=>{
      const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"));
      let size=0;
      const data=stream.pipeThrough(new TransformStream({transform(chunk,c){
        size+=chunk.byteLength;if(size>64000000)throw Error();c.enqueue(chunk);
      }}));
      return await new Response(data).json();
    };
    const raw=await download("notmeter-ranking-custom-cp-training-dummy-60s-boss-1.json.gz");
    const revision=await hex(raw);
    const exists=await fetch(tables+"online?select=revision&revision=eq."+revision,{headers});
    if(!exists.ok)return answer(502,"lookup "+exists.status);
    if((await exists.json()).length)return answer(200,"unchanged");
    stage="members";
    const list=await fetch("https://raw.githubusercontent.com/55TrillionAlien/Scorpion/main/members.json",{signal:AbortSignal.timeout(10000)});
    if(!list.ok) return answer(502,"members "+list.status);
    const members=await list.json();
    if(!Array.isArray(members)||!members.length||members.some(n=>typeof n!=="string"||!n.trim()))return answer(422,"members");
    const roster=new Set(members.map(n=>n.trim()));
    const summaries=await decode(await download("custom-cp/training-dummy-60s.json.gz"));
    if(summaries.schema!=="notmeter-web-custom-cp-v4"||!summaries.views?.length) return answer(422,"statistics");
    const stats=new Map();
    for(const v of summaries.views){
      if(v.dungeonKey!=="training-dummy-60s"||v.bossIndex!==1||v.period!=="All"||v.periodLabel!=="전체 기간")continue;
      if(!Number.isFinite(Date.parse(v.generatedAt)))continue;
      for(const r of v.rows){
        if(![r.sampleCount,r.medianDps,r.p75Dps,r.p90Dps,r.maxDps].every(n=>Number.isFinite(n)&&n>0))continue;
        if(r.medianDps>r.p75Dps||r.p75Dps>r.p90Dps||r.p90Dps>r.maxDps)continue;
        stats.set(v.cpTierIndex+"/"+r.jobName,{at:v.generatedAt,count:r.sampleCount,median:r.medianDps,p75:r.p75Dps,p90:r.p90Dps,max:r.maxDps});
      }
    }
    if(!stats.size)return answer(422,"period");
    stage="scores";
    const d=await decode(raw);
    if(Date.parse(d.generatedAt)!==Date.parse(summaries.generatedAt))return answer(409,"generation mismatch");
    if(d.schema!=="notmeter-web-custom-cp-rank-chunk-v2"||d.dungeonKey!=="training-dummy-60s"||d.bossIndex!==1||!d.rankBuckets?.length||!Number.isFinite(Date.parse(d.generatedAt)))return answer(422,"schema");
    const scores=new Map();
    for(const {J,B,L} of d.rankBuckets){
      if(B!==1)continue;
      for(const {N,S,A,C,U,X} of L){
        if(S!==2011||A!==false||U!==60||!roster.has(N))continue;
        const damage60=Math.round(X*60);
        if(!J||!Number.isSafeInteger(C)||C<=0||!Number.isFinite(X)||!Number.isSafeInteger(damage60)||damage60<=0) return answer(422,"score");
        const tier=summaries.cpTiers.find((t:any)=> (C<800000?t.index===99:t.index!==99)&&t.minCombatPower<=C&&C<(t.maxCombatPowerExclusive??Infinity));
        const base=tier&&stats.get(tier.index+"/"+J);
        const comparison=base?{...base,low:tier.minCombatPower,high:tier.maxCombatPowerExclusive??null}:null;
        scores.set([N,J,C,damage60].join("/"),{name:N,job:J,cp:C,damage60,stats:comparison});
      }
    }
    stage="write";
    const saved=await fetch(tables+"online?on_conflict=revision",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return=minimal"},
      body:JSON.stringify({revision,source_ref:ref,generated_at:d.generatedAt,scores:[...scores.values()]})});
    return saved.ok?answer(200,"scores "+scores.size):answer(502,"write "+saved.status);
  }catch{return answer(502,stage)}
});
