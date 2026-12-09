import { Suspense } from "react";
import Workspace from "@/components/Workspace";

export const metadata = { title: "Compare — Elle" };

export default function ComparePage() {
  return (
    <Suspense>
      <Workspace />
    </Suspense>
  );
}
