import { Suspense } from "react";
import { cachedIssuerCheck, issuerProblemText } from "@/lib/oidc-check";

const FIX_URL =
  "https://diegoheer.github.io/deckview/getting-started/oidc/#deckview-cannot-reach-your-provider";

// Streams in after the page, so a slow provider never holds back the sign-in button.
export function IssuerWarning({ issuer }: { issuer: string }) {
  return (
    <Suspense fallback={null}>
      <IssuerProblem issuer={issuer} />
    </Suspense>
  );
}

async function IssuerProblem({ issuer }: { issuer: string }) {
  const problem = issuerProblemText(issuer, await cachedIssuerCheck(issuer));
  if (!problem) return null;
  return (
    <p role="alert" className="text-[13px] text-bad">
      {problem}{" "}
      <a href={FIX_URL} className="underline">
        How to fix this
      </a>
    </p>
  );
}
