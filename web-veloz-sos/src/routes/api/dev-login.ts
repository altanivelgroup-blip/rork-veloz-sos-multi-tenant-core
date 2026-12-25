import {createFileRoute} from "@tanstack/react-router";
export const Route=createFileRoute("/api/dev-login")({server:{handlers:{POST:async()=>Response.json({error:"Demo login disabled"},{status:403})}}});
