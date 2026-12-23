declare module '*.css' {}

declare module '*.svg' {
  const src: string
  export default src
}

declare module '*.webp' {
  const src: string
  export default src
}

declare module '*.html' {
  const bundle: import('bun').HTMLBundle
  export default bundle
}
