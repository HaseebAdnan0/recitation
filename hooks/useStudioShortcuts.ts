"use client";

import { useEffect } from "react";
import { useStudio } from "@/lib/store";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input:not([type=range]):not([type=color]), textarea, select"));

/** Run what a key press asks for. Returns false when it asks for nothing. */
function runShortcut({ code, ctrlKey, metaKey, shiftKey, altKey }: KeyboardEvent): boolean {
  const { selectedBackgroundId, selectedSegmentId, segments, ...studio } = useStudio.getState();
  const isCommand = (ctrlKey || metaKey) && !altKey;

  if (isCommand && code === "KeyZ") {
    if (shiftKey) studio.redo();
    else studio.undo();
    return true;
  }
  if (isCommand && code === "KeyY") {
    studio.redo();
    return true;
  }
  if (isCommand && !shiftKey && code === "KeyD") {
    if (selectedBackgroundId) studio.duplicateBackground(selectedBackgroundId);
    else if (selectedSegmentId) studio.duplicateSegment(selectedSegmentId);
    return true;
  }
  if (!isCommand && (code === "Delete" || code === "Backspace")) {
    if (selectedBackgroundId) studio.removeBackgrounds([selectedBackgroundId]);
    else if (selectedSegmentId && segments.length > 1) studio.removeSegment(selectedSegmentId);
    return true;
  }
  return false;
}

/** Timeline keys: Ctrl+D duplicates, Delete removes, Ctrl+Z and Ctrl+Shift+Z undo and redo. */
export function useStudioShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target) || document.querySelector('[role="dialog"]')) return;
      if (runShortcut(event)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
