// A file imported with ?url is its address in the build (Vite): the proofs' setup files
// (setups.ts).
declare module '*?url' {
  const url: string
  export default url
}
