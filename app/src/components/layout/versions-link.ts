/** The live version picker on GitHub Pages. */
export const VERSIONS_PAGE = "https://nitzpo.github.io/sl5/";

/**
 * Where the header's "Versions" goes. The Pages deploy builds each version
 * under its own prefix (`/sl5/v2/`), and the version picker is that prefix's
 * parent. Anywhere else — `npm run dev` and `npm run preview` serve the app at
 * `/sl5/`, and a preview build with a relative base — the parent is not the
 * picker, so the link goes to the live picker on Pages instead.
 */
export function versionsHref(base: string): string {
  return /\/v\d+\/$/.test(base) ? `${base}../` : VERSIONS_PAGE;
}
