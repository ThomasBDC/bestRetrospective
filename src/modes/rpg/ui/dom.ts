type Props = Record<string, string | number | boolean | undefined | ((e: Event) => void)>;

/** Crée un élément. Les clés onX deviennent des écouteurs, `text` le contenu, le reste des attributs. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'text') e.textContent = String(v);
    else if (k === 'class') e.className = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...children.filter((c) => c !== null));
  return e;
}

/** Garde la tabulation à l'intérieur d'une fenêtre. */
export function trapFocus(box: HTMLElement, e: KeyboardEvent) {
  if (e.key !== 'Tab') return;
  const items = [...box.querySelectorAll<HTMLElement>('button:not([disabled]), [href]')].filter((b) => b.offsetParent);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
