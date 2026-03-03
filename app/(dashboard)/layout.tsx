import { Sidebar } from "@/components/sidebar";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    return (
        <div className="min-h-screen bg-background flex">
            <Sidebar userEmail={user.email} />
            <main className="flex-1 ml-20 min-h-screen overflow-x-hidden">
                <div className="p-6 lg:p-8 w-full">{children}</div>
            </main>
        </div>
    );
}
