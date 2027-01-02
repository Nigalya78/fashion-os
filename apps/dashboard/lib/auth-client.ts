"use client";

import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { at } from "./base-path";

export const authClient = createAuthClient({ basePath: at("/api/auth"), plugins: [twoFactorClient()] });
