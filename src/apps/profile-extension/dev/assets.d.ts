// esbuild's loaders, which tools/lib/dev-pages.ts sets: `binary` makes a module of a `.wasm` file's bytes, and `dataurl`
// one of a `.ttf` font as a data URL.
declare module "*.wasm" {
  const bytes: Uint8Array
  export default bytes
}

declare module "*.ttf" {
  const url: string
  export default url
}
