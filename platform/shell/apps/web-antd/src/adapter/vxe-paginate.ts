/**
 * 客户端分页切片：用于「query 一次拉回全量数组」的 VxeGrid 列表。
 * vxe proxy 模式下，若 query 返回完整数组且 total=数组长度，会按服务端分页对待、不再切片，
 * 导致分页器显示却切不动。此 helper 按当前页码切出该页数据，total 仍是总数。
 *
 *   query: async (page, fv) => paginate(page, await fetchAll(fv))
 */
export function paginate<T>(
  page: { page?: { currentPage?: number; pageSize?: number }; currentPage?: number; pageSize?: number } | any,
  full: T[],
): { items: T[]; total: number } {
  // vxe 的 ProxyAjaxQueryParams 把页码放在 page.page.{currentPage,pageSize}；兼容扁平结构。
  const p = page?.page ?? page ?? {};
  const size = p.pageSize ?? 20;
  const cur = p.currentPage ?? 1;
  const start = (cur - 1) * size;
  return { items: full.slice(start, start + size), total: full.length };
}
