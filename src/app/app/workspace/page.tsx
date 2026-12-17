import type { Metadata } from "next";

import { Workspace } from "@/components/workspace/workspace";

export const metadata: Metadata = {
  title: "Workspace",
  description:
    "Upload or paste a document and turn it into natural audio. Everything is processed locally on your device.",
};

export default function WorkspacePage() {
  return <Workspace />;
}
