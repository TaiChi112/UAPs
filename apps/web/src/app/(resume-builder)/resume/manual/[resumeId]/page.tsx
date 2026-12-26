"use client";

import { useParams } from "next/navigation";

import { ManualResumeEditorContainer } from "@/features/resume-builder/components/manual/manual-resume-editor-container";

export default function ResumeBuilderEditResumePage() {
  const params = useParams<{ resumeId: string }>();

  return <ManualResumeEditorContainer resumeId={params.resumeId} />;
}
