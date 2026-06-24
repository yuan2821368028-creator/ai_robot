export interface ModuleBoundTodoSource {
  requiredModule?: string;
}

export function filterTodoSourcesByModules<T extends ModuleBoundTodoSource>(
  sources: T[],
  moduleIds: string[],
) {
  const mounted = new Set(moduleIds);
  return sources.filter((source) => !source.requiredModule || mounted.has(source.requiredModule));
}
