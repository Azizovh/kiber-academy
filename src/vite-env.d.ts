declare module 'virtual:lesson-meta' {
  const meta: Record<string, { readMinutes: number; quiz: number; cards: number }>;
  export default meta;
}

declare module '*?url' {
  const url: string;
  export default url;
}

// The asyncify build of php-wasm 8.3 (alias in vite.config.ts); passed to loadPHPRuntime as the loader module.
declare module 'php-wasm-8-3' {
  const loader: Record<string, unknown>;
  export = loader;
}
