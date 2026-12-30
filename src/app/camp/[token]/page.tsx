import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/server";
import { FamilyView } from "./family-view";
import type { FamilyCamp } from "./types";

export const metadata: Metadata = { title: "Camp merit badges", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function FamilyCampPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9]{24,64}$/.test(token)) notFound();
  const { data } = await createPublicClient().rpc("public_camp_family", { p_token: token });
  if (!data) notFound();
  return <FamilyView token={token} initial={data as FamilyCamp} />;
}
