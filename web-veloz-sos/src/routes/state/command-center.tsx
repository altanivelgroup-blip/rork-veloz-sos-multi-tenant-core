import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/veloz/AppShell";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/state/command-center")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — StateCommandCenter",description:"Veloz SOS command console."}), component:()=> <AppShell mode="console"/> });
