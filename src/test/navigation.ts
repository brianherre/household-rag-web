/** An in-memory stand-in for next/navigation, so pages render without Next's router. */
import { useSyncExternalStore } from "react";
import { vi } from "vitest";

let path = "/";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setPath(next: string): void {
  path = next;
  listeners.forEach((listener) => listener());
}

export function currentPath(): string {
  return path;
}

export const router = {
  push: vi.fn((to: string) => setPath(to)),
  replace: vi.fn((to: string) => setPath(to)),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

export function resetNavigation(): void {
  path = "/";
  router.push.mockClear();
  router.replace.mockClear();
}

export const navigationMock = {
  useRouter: () => router,
  usePathname: () => useSyncExternalStore(subscribe, () => path, () => path),
  useParams: () => {
    const current = useSyncExternalStore(subscribe, () => path, () => path);
    const match = /^\/c\/([^/]+)$/.exec(current);
    return match ? { threadId: decodeURIComponent(match[1]) } : {};
  },
};
