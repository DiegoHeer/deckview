import QRCode from "qrcode";

export type PairQr = { pairUrl: string; qrSvg: string };

export async function pairQr(appUrl: string, code: string): Promise<PairQr> {
  const pairUrl = `${appUrl}/remote/${code}`;
  const qrSvg = await QRCode.toString(pairUrl, { type: "svg", margin: 0 });
  return { pairUrl, qrSvg };
}
