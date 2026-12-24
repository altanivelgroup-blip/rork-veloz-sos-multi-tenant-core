import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/veloz/AppShell";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/fleet/dashboard")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — FleetDashboard",description:"Veloz SOS command console."}), component:()=> <AppShell mode="console"/> });
