declare module '*.generated.json' {
  const migration: {
    readonly ddl: string;
    readonly schema: readonly string[];
  };
  export default migration;
}
