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
    stage="source";
    const url="https://raw.githubusercontent.com/Not4You-Dev/NotMeter-Web-CP-Cache/"+ref+"/data/notmeter-ranking-custom-cp-training-dummy-60s-boss-1.json.gz";
    const res=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:"error"});
    if(!res.ok)return answer(502,"source "+res.status);
    const raw=await res.arrayBuffer();
    if(raw.byteLength>16000000)return answer(413,"oversize");
    const revision=await hex(raw);
    const exists=await fetch(tables+"pilot?select=revision&revision=eq."+revision,{headers});
    if(!exists.ok)return answer(502,"lookup "+exists.status);
    if((await exists.json()).length)return answer(200,"unchanged");
    stage="decode";
    const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"));
    let bytes=0;
    const bounded=stream.pipeThrough(new TransformStream({transform(c,ctl){
      bytes+=c.byteLength;if(bytes>64000000)throw Error();ctl.enqueue(c);
    }}));
    const d=await new Response(bounded).json();
    if(d.schema!=="notmeter-web-custom-cp-rank-chunk-v2"||d.dungeonKey!=="training-dummy-60s"||d.bossIndex!==1||!d.rankBuckets?.length||!Number.isFinite(Date.parse(d.generatedAt)))return answer(422,"schema");
    const scores=new Map();
    for(const {J,B,L} of d.rankBuckets){
      if(B!==1)continue;
      for(const {N,S,A,C,U,X} of L){
        if(S!==2011||A!==false||U!==60||!["어둠의염화","시크한허니"].includes(N))continue;
        const damage60=Math.round(X*60);
        if(!J||!Number.isSafeInteger(C)||C<=0||!Number.isFinite(X)||!Number.isSafeInteger(damage60)||damage60<=0) return answer(422,"score");
        scores.set([N,J,C,damage60].join("/"),{name:N,job:J,cp:C,damage60});
      }
    }
    stage="write";
    const saved=await fetch(tables+"pilot?on_conflict=revision",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return=minimal"},
      body:JSON.stringify({revision,source_ref:ref,generated_at:d.generatedAt,scores:[...scores.values()]})});
    return saved.ok?answer(200,"scores "+scores.size):answer(502,"write "+saved.status);
  }catch{return answer(502,stage)}
});
