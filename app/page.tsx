import { UrlToMarkdown } from "@/components/url-to-markdown";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  return (
    <main>
      <UrlToMarkdown signedIn={Boolean(data?.claims)} />
    </main>
  );
}
