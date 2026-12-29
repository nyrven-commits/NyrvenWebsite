import { useEffect, useState } from 'react';

export interface TocItem {
  id: string;
  label: string;
}

export interface TocNavProps {
  items: TocItem[];
  title?: string;
}

export function TocNav({ items, title = 'On This Page' }: TocNavProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? '');

  useEffect(() => {
    if (!items.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0.05 },
    );

    items.forEach((item) => {
      const node = document.getElementById(item.id);
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [items]);

  return (
    <nav aria-label={title} className="sticky top-[96px] space-y-sm">
      <p className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
        {title}
      </p>
      <ul className="space-y-1 border-l border-light-border dark:border-dark-border">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={() => setActiveId(item.id)}
                className={`-ml-px block border-l-2 py-1 pl-md text-body-sm transition-colors duration-state-change ${
                  isActive
                    ? 'border-accent-cyan font-medium text-light-on-background dark:text-dark-primary'
                    : 'border-transparent text-light-text-muted hover:text-light-on-background dark:text-dark-text-muted dark:hover:text-dark-primary'
                }`}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
