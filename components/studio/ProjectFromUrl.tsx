"use client";

import { useEffect, useState } from "react";
import { OpenProjectError } from "@/components/studio/OpenProjectError";
import { Button } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { useOpenProject } from "@/hooks/useOpenProject";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useStudio } from "@/lib/store";

/** Opens the project in the address, then keeps the open project there so a reload comes back to it. */
export function ProjectFromUrl({ children }: { children: React.ReactNode }) {
  const [params, setParams] = useUrlParams();
  const urlId = params.get("project");
  const openId = useStudio((s) => s.projectId);
  const { open, chooseFile, error, isFileMissing } = useOpenProject();
  const [wantedId, setWantedId] = useState(() => (urlId === openId ? null : urlId));

  useEffect(() => {
    if (!wantedId) return;
    void open(wantedId).then((opened) => opened && setWantedId(null));
  }, [wantedId, open]);

  useEffect(() => {
    if (!wantedId && urlId !== openId) setParams({ project: openId });
  }, [wantedId, urlId, openId, setParams]);

  if (!wantedId) return children;
  if (!error) return <PageSpinner />;

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-5 py-16">
      <OpenProjectError
        error={error}
        isFileMissing={isFileMissing}
        onChooseFile={(file) => void chooseFile(file).then((opened) => opened && setWantedId(null))}
      />
      <div className="flex gap-2">
        {!isFileMissing && <Button onClick={() => void open(wantedId).then((opened) => opened && setWantedId(null))}>Try again</Button>}
        <Button variant="secondary" onClick={() => setWantedId(null)}>
          Go to the Studio
        </Button>
      </div>
    </div>
  );
}
