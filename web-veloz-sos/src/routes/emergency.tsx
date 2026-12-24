import { createFileRoute } from "@tanstack/react-router";
import { EmergencyCommand } from "@/components/veloz/EmergencyCommand";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/emergency")({
  head: (ctx) => seo(ctx, { title: "Veloz Emergency Command", description: "Activate a roadside SOS and chat live." }),
  component: EmergencyCommand,
});
