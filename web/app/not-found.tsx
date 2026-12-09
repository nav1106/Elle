import ErrorScene from "@/components/ErrorScene";

export const metadata = { title: "404 \u2014 Elle" };

export default function NotFound() {
  return <ErrorScene code={404} />;
}
