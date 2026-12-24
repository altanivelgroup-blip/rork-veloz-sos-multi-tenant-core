import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/veloz/AppShell";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/hq/command-center")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — HqCommandCenter",description:"Veloz SOS command console."}), component:()=> <AppShell mode="console"/> });
