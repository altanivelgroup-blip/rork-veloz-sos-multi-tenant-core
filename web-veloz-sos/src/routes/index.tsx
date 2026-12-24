import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/veloz/AppShell";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — Command Center",description:"Multi-tenant roadside emergency command for HQ, states, counties and carriers."}), component:()=> <AppShell mode="console"/> });
