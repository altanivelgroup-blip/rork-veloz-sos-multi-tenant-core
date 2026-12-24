import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/delete-account")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const s=serviceClient();
  await s.from("profiles").delete().eq("id",user.id);
  const {error}=await s.auth.admin.deleteUser(user.id);
  if(error) return json({error:error.message},500);
  return json({ok:true});
}}}})
