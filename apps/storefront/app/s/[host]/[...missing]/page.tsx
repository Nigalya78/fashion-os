import { notFound } from "next/navigation";

// Any other address inside a shop gets the shop's own missing page, not the bare one.
export default function Missing() {
  notFound();
}
