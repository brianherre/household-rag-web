/** A stand-in for next/link that navigates through the test router. */
import type { AnchorHTMLAttributes, ReactNode } from "react";

import { router } from "./navigation";

export default function Link({
  href,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        router.push(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
