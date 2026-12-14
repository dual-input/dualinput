// esbuild's `dataurl` loader, which tools/lib/dev-pages.ts sets, makes a module of a `.png` picture or a `.woff2` font
// as a data URL.
declare module "*.png" {
  const url: string
  export default url
}

declare module "*.woff2" {
  const url: string
  export default url
}
