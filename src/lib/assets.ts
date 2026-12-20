/**
 * Resolve a public asset path against Vite's base URL.
 * With `base: './'` in vite.config.ts the build works at a domain root
 * (Vercel, custom domain) as well as under a sub-path (GitHub Pages project site).
 */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${path.replace(/^\//, '')}`
}
