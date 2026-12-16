import { redirect } from "next/navigation";

import { SettingsForm } from "@/components/settings-form";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  // Authorize from the server-verified identity, not from client state.
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) redirect("/auth/login?next=/settings");

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, display_name")
    .eq("id", data.claims.sub)
    .single();

  return (
    <main className="flex flex-1 items-start justify-center py-10">
      <div className="w-full max-w-sm">
        <SettingsForm
          userId={data.claims.sub}
          email={profile?.email ?? data.claims.email ?? ""}
          displayName={profile?.display_name ?? ""}
        />
      </div>
    </main>
  );
}
