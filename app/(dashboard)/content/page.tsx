import { createClient } from "@/lib/supabase/server";
import { createProductionClient } from "@/lib/supabase/production-client";
import { redirect } from "next/navigation";
import { ContentClient } from "./content-client";

export default async function ContentPage() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    // Fetch production livestreams (for "Publicados")
    const productionClient = createProductionClient();
    const { data: pastLivestreams } = await productionClient
        .from("past_livestreams")
        .select("*")
        .order("created_at", { ascending: false });

    const enrichedLivestreams = pastLivestreams || [];

    // Fetch local media (unpublished drafts or backing data)
    const { data: localMedia } = await supabase
        .from("media")
        .select("*")
        .order("created_at", { ascending: false });

    return <ContentClient pastLivestreams={enrichedLivestreams} localMedia={localMedia || []} />;

}
