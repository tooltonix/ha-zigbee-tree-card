/** Keeps the page behind an open dialog from scrolling. The browser only blocks its controls. */

const opened = new Set<HTMLDialogElement>();
let restore: (() => void) | null = null;

/** Lets the page scroll again once no dialog is left. Also notices one that was removed while open. */
export function releasePage(): void {
  for (const dialog of opened) if (!dialog.open || !dialog.isConnected) opened.delete(dialog);
  if (opened.size > 0) return;
  restore?.();
  restore = null;
}

export function showModal(dialog: HTMLDialogElement): void {
  dialog.showModal();
  opened.add(dialog);
  dialog.addEventListener('close', releasePage);
  if (restore) return;
  const { style, clientWidth } = document.documentElement;
  const { overflow, scrollbarGutter } = style;
  // Without the scrollbar the page would get wider and jump.
  if (window.innerWidth > clientWidth) style.scrollbarGutter = 'stable';
  style.overflow = 'hidden';
  restore = () => Object.assign(style, { overflow, scrollbarGutter });
}
