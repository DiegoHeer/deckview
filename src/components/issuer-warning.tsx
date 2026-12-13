import { cachedIssuerCheck, issuerProblemText } from "@/lib/oidc-check";

const FIX_URL =
  "https://diegoheer.github.io/deckview/sign-in/oidc/#deckview-cannot-reach-your-provider";

export async function IssuerWarning({ issuer }: { issuer: string }) {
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
