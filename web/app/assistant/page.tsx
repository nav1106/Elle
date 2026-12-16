import { Suspense } from "react";
import Workspace from "@/components/Workspace";
import AssistantPanel from "@/components/AssistantPanel";
import styles from "@/components/AssistantPanel.module.css";
import "./assistant.css";

export const metadata = {
  title: "Assistant — Elle",
  description: "Ask what changed between two contract versions. An agent network runs in your browser on your own AI key, and Elle's firewall checks every answer against the comparison.",
};

export default function AssistantPage() {
  return (
    <div className={styles.page}>
      <div className={styles.work}>
        <Suspense>
          <Workspace agent />
        </Suspense>
      </div>
      <AssistantPanel />
    </div>
  );
}
