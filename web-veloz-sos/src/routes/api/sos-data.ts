import {createFileRoute} from "@tanstack/react-router";
import {authedUser,json} from "@/server/db";
import {execute} from "@/server/sos-store";
export const Route=createFileRoute("/api/sos-data")({server:{handlers:{POST:async({request})=>{
 try{const u=await authedUser(request);if(!u)return json({error:"Sign in required"},401);const raw=await request.text();if(raw.length>300000)return json({error:"Request too large"},413);const result=await execute(JSON.parse(raw),u.id);return json(result,result.error?400:200);}
 catch{return json({error:"SOS Firebase server configuration or connection unavailable"},503);}
}}}});
