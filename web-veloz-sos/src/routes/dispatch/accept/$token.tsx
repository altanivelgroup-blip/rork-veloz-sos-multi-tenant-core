import { createFileRoute } from "@tanstack/react-router";
import { DispatchAccept } from "@/components/veloz/DispatchAccept";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/dispatch/accept/$token")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — Job offer",description:"Review and accept a dispatch offer."}), component:function(){ const {token}=Route.useParams(); return <DispatchAccept token={token}/>; } });
