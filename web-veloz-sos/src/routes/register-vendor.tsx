import { createFileRoute } from "@tanstack/react-router";
import { VendorRegister } from "@/components/veloz/VendorRegister";
import { seo } from "@/lib/seo";
export const Route = createFileRoute("/register-vendor")({ head:(ctx)=>seo(ctx,{title:"Veloz SOS — Register your shop",description:"Register your tow or repair shop with Veloz SOS."}), component:VendorRegister });
