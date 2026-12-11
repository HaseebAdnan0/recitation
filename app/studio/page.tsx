import { SignInGate } from "@/components/auth/SignInGate";
import { StudioView } from "@/components/studio/StudioView";

export default function StudioPage() {
  return (
    <SignInGate
      title="Sign in to use the Studio"
      body="It's free. Your projects save to your account as you work, so you can come back to them any time."
    >
      <StudioView />
    </SignInGate>
  );
}
