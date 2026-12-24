import { createFileRoute } from "@tanstack/react-router";
import { isStripeConnected, isTwilioConnected, json } from "@/server/db";
export const Route = createFileRoute("/api/integrations-status")({ server:{ handlers:{ GET:()=>json({stripe:isStripeConnected(), twilio:isTwilioConnected()}) } } });
