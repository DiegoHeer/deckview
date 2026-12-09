import type { Metadata } from "next";
import { PairPhone } from "./pair-phone";

export const metadata: Metadata = {
  title: "Remote",
  robots: { index: false, follow: false },
};

export default async function RemotePage({
  params,
}: PageProps<"/remote/[code]">) {
  const { code } = await params;
  return <PairPhone code={code} />;
}
