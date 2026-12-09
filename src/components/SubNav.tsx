"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import styles from "./SubNav.module.css";

export type SubNavItem = {
  href: string;
  label: string;
  count?: number;
};

type SubNavProps = {
  label: string;
  items: SubNavItem[];
  secondary?: boolean;
};

export function SubNav({ label, items, secondary = false }: SubNavProps) {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);
  const activeHref = items
    .map((item) => item.href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];

  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active) return;
    const outside = active.offsetLeft < list.scrollLeft || active.offsetLeft + active.offsetWidth > list.scrollLeft + list.clientWidth;
    if (outside) list.scrollLeft = active.offsetLeft - 16;
  }, [pathname]);

  return (
    <nav className={secondary ? `${styles.leiste} ${styles.zweit}` : styles.leiste} aria-label={label}>
      <ul ref={listRef}>
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} aria-current={item.href === activeHref ? "page" : undefined}>
              {item.label}
              {item.count !== undefined && <span className={styles.zahl}>{item.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
