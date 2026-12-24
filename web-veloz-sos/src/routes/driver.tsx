import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/veloz/AppShell";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/driver")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — Driver",description:"Send an SOS and track your responder."}), component:()=> <AppShell mode="driver"/> });
