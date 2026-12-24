import { createFileRoute } from "@tanstack/react-router";
import { VelozSosLiveMapConsole } from "@/components/live-map/VelozSosLiveMapConsole";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/live-map")({
  head: (ctx) => seo(ctx, { title: "VelozSOS Live Map — Dispatch Console", description: "Live SOS, approved vendors and patrol units on the veloz-os Firebase map." }),
  component: VelozSosLiveMapConsole,
});
