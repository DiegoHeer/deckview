import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Viewer } from "@/app/(viewer)/decks/[deckId]/viewer";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { ToastProvider } from "@/components/toast";
import { getDb } from "@/db/client";
import { recordVisit } from "@/db/links";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE } from "@/lib/link-gate";
import { clientIp, recordLinkMiss } from "@/lib/link-limit";
import { loadPublicView } from "@/lib/public-view";
import { GateForm } from "./gate-form";

const NO_INDEX = { index: false, follow: false };

export async function generateMetadata({
  params,
}: PageProps<"/s/[name]">): Promise<Metadata> {
  const page = await load((await params).name, undefined);
  const title =
    page.kind === "gate"
      ? page.title
      : page.kind === "view"
        ? page.data.title
        : null;
  return {
    title: title ? `${title} · DeckView` : "DeckView",
    robots: NO_INDEX,
  };
}

export default async function PublicLinkPage({
  params,
  searchParams,
}: PageProps<"/s/[name]">) {
  const { name } = await params;
  const { v } = await searchParams;
  const requested = typeof v === "string" ? v : undefined;
  const page = await load(name, requested);
  const requestHeaders = await headers();

  if (page.kind === "missing") {
    recordLinkMiss(clientIp(requestHeaders));
    notFound();
  }
  if (page.kind === "inactive") return <Inactive reason={page.reason} />;
  if (page.kind === "gate") {
    return (
      <AuthCard centered>
        <Logo size={40} />
        <h2>{page.title}</h2>
        <p>
          Shared by {page.ownerName ?? "the owner"}. Enter your email to view.
        </p>
        <GateForm name={name} />
        <small className="text-xs text-mu">Powered by DeckView</small>
      </AuthCard>
    );
  }

  // A gated link records its visit when the email is sent; a version
  // switch is the same visit.
  if (!page.gated && requested === undefined) {
    recordVisit(getDb(), page.linkId, null, requestHeaders.get("user-agent"));
  }
  return (
    <ToastProvider>
      <Viewer data={page.data} />
    </ToastProvider>
  );
}

async function load(name: string, requested: string | undefined) {
  await connection();
  const gate = (await cookies()).get(GATE_COOKIE)?.value;
  return loadPublicView(getDb(), readAuthEnv().secret, name, {
    gate,
    requested,
  });
}

function Inactive({ reason }: { reason: "revoked" | "expired" }) {
  return (
    <AuthCard centered>
      <Logo size={40} />
      <h2>This link is not active</h2>
      <p>
        {reason === "revoked"
          ? "The owner turned this link off. Ask them for a new one."
          : "This link has expired. Ask the owner for a new one."}
      </p>
    </AuthCard>
  );
}
