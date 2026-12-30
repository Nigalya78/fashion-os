"use client";

import { TwoStepSetUp } from "@fashionos/ui/two-step-setup";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";

const authClient = createAuthClient({ plugins: [twoFactorClient()] });

export function SetUp() {
  const router = useRouter();
  return (
    <TwoStepSetUp
      enable={async (password) => {
        const { data, error } = await authClient.twoFactor.enable({ password });
        return error || !data || !("totpURI" in data) ? { error: error?.message ?? "Could not start. Try again." } : (data as { totpURI: string; backupCodes: string[] });
      }}
      verify={async (code) => {
        const { error } = await authClient.twoFactor.verifyTotp({ code });
        if (error) return error.message ?? "That code is not right";
        router.push("/");
        router.refresh();
      }} />
  );
}
