import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Viewer } from "@/app/(viewer)/decks/[deckId]/viewer";
import { AuthCard } from "@/components/auth-card";
import { Logo } from "@/components/logo";
import { ToastProvider } from "@/components/toast";
import { getDb } from "@/db/client";
import { readAuthEnv } from "@/lib/env";
import { GATE_COOKIE } from "@/lib/link-gate";
import { clientIp, recordLinkMiss } from "@/lib/link-limit";
import { type GateAsk, loadPublicView } from "@/lib/public-view";
import { slideParam } from "@/lib/slide-param";
import { VISITOR_COOKIE } from "@/lib/visit-cookies";
import { GateForm } from "./gate-form";

const NO_INDEX = { index: false, follow: false };

export async function generateMetadata({
  params,
}: PageProps<"/s/[name]">): Promise<Metadata> {
  const page = await load((await params).name, {});
  const title =
    page.kind === "gate"
      ? page.title
      : page.kind === "view"
        ? page.data.title
        : null;
  return {
    title: title ?? { absolute: "DeckView" },
    robots: NO_INDEX,
  };
}

export default async function PublicLinkPage({
  params,
  searchParams,
}: PageProps<"/s/[name]">) {
  const { name } = await params;
  const { v, comment, slide } = await searchParams;
  const page = await load(name, {
    requested: typeof v === "string" ? v : undefined,
    comment: typeof comment === "string" ? comment : undefined,
  });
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
        <GateForm
          name={name}
          title={page.title}
          prompt={gatePrompt(page.ownerName, page.ask)}
          ask={page.ask}
        />
        <small className="text-xs text-mu">Powered by DeckView</small>
      </AuthCard>
    );
  }

  // The viewer starts the visit itself (POST /s/<name>/visit).
  return (
    <ToastProvider>
      <Viewer data={page.data} track={name} startSlide={slideParam(slide)} />
    </ToastProvider>
  );
}

async function load(
  name: string,
  ask: { requested?: string; comment?: string },
) {
  await connection();
  const jar = await cookies();
  return loadPublicView(getDb(), readAuthEnv().secret, name, {
    gate: jar.get(GATE_COOKIE)?.value,
    visitor: jar.get(VISITOR_COOKIE)?.value,
    ...ask,
  });
}

function Inactive({ reason }: { reason: "revoked" | "expired" }) {
  return (
    <AuthCard centered>
      <Logo size={40} />
      <h1>This link is not active</h1>
      <p>
        {reason === "revoked"
          ? "The owner turned this link off. Ask them for a new one."
          : "This link has expired. Ask the owner for a new one."}
      </p>
    </AuthCard>
  );
}

function gatePrompt(owner: string | null, ask: GateAsk): string {
  return `Shared by ${owner ?? "the owner"}. ${askFor(ask)}`;
}

function askFor(ask: GateAsk): string {
  if (ask.verify) {
    return ask.password
      ? "Enter your email and the password. We send you a code to view the deck."
      : "Enter your email. We send you a code to view the deck.";
  }
  if (ask.email && ask.password) {
    return "Enter your email and the password to view.";
  }
  return ask.password
    ? "Enter the password to view."
    : "Enter your email to view.";
}
