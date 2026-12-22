// Sound effects bundled into the plugin as data URIs (esbuild's dataurl loader, build/build.mjs).
declare module "*.wav" {
  const url: string;
  export default url;
}
// The category icons, bundled the same way (src/icons).
declare module "*.png" {
  const url: string;
  export default url;
}
// And the font of the Store and the shopping cart (src/fonts).
declare module "*.woff2" {
  const url: string;
  export default url;
}
