"use client";

import { useCallback } from "react";
import { useSearchParams } from "next/navigation";

export type UrlParams = Record<string, string | null | undefined>;

/** This page's address with some parameters set, or removed where they are empty. */
export function pathWithParams(changes: UrlParams): string {
  const params = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(changes)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  const query = params.toString();
  return `${window.location.pathname}${query && `?${query}`}${window.location.hash}`;
}

/** The page's parameters, kept in the address so a search can be shared or reloaded. */
export function useUrlParams() {
  const params = useSearchParams();
  const setParams = useCallback((changes: UrlParams) => {
    window.history.replaceState(null, "", pathWithParams(changes));
  }, []);
  return [params, setParams] as const;
}
