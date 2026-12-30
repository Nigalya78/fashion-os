"use client";

import { Button } from "@fashionos/ui";

export const PrintButton = () => <Button type="button" variant="secondary" onClick={() => window.print()}>Print packing slip</Button>;
