import { notFound } from "next/navigation";
import ErrorScene, { ERRORS } from "@/components/ErrorScene";

/** Preview any error scene: /oops/404, /oops/413, /oops/503 ... */
export function generateStaticParams() {
  return Object.keys(ERRORS).map((code) => ({ code }));
}

export default async function Oops({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const n = Number(code);
  if (!ERRORS[n]) notFound();
  return <ErrorScene code={n} />;
}
