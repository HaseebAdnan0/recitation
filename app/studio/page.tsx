import { Suspense } from "react";
import { SignInGate } from "@/components/auth/SignInGate";
import { ProjectFromUrl } from "@/components/studio/ProjectFromUrl";
import { StudioView } from "@/components/studio/StudioView";
import { PageSpinner } from "@/components/ui/Modal";

export default function StudioPage() {
  return (
    <SignInGate
      title="Sign in to use the Studio"
      body="It's free. Your projects save to your account as you work, so you can come back to them any time."
    >
      <Suspense fallback={<PageSpinner />}>
        <ProjectFromUrl>
          <StudioView />
        </ProjectFromUrl>
      </Suspense>
    </SignInGate>
  );
}
