// A file imported with ?url is its address in the build (Vite): the proofs' setup files
// (proofs/setups.ts).
declare module '*?url' {
  const url: string
  export default url
}
