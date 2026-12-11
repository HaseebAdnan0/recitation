import type { BackgroundAsset } from "@/lib/types";

const DRAG_TYPE = "application/x-ayahtv-background";

/** Let a background be dragged onto the timeline. */
export function startBackgroundDrag(transfer: DataTransfer, background: BackgroundAsset) {
  transfer.effectAllowed = "copy";
  transfer.setData(DRAG_TYPE, JSON.stringify(background));
}

export function isBackgroundDrag(transfer: DataTransfer): boolean {
  return transfer.types.includes(DRAG_TYPE) || transfer.types.includes("Files");
}

export function draggedBackground(transfer: DataTransfer): BackgroundAsset | null {
  const data = transfer.getData(DRAG_TYPE);
  return data ? (JSON.parse(data) as BackgroundAsset) : null;
}
