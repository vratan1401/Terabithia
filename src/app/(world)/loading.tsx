import { FarmOverlay } from "@/components/SaveButton";

/** Shown while any place (house, lab, harbour, archive, book, settings) is loading. */
export default function Loading() {
  return <FarmOverlay label="On the way…" />;
}
