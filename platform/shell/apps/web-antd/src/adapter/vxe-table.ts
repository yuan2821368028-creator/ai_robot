import type { VxeGridPropTypes } from '@vben/plugins/vxe-table';

import type { VxeTableGridOptions } from '@vben/plugins/vxe-table';

import type { ComponentPropsMap, ComponentType } from './component';

import { h } from 'vue';

import {
  setupVbenVxeTable,
  useVbenVxeGrid as useGrid,
} from '@vben/plugins/vxe-table';

import { Button, Image } from 'ant-design-vue';

import { useVbenForm } from './form';

setupVbenVxeTable({
  configVxeTable: (vxeUI) => {
    vxeUI.setConfig({
      grid: {
        align: 'center',
        border: 'inner',
        columnConfig: {
          resizable: true,
        },
        minHeight: 180,
        formConfig: {
          // 全局禁用vxe-table的表单配置，使用formOptions
          enabled: false,
        },
        proxyConfig: {
          autoLoad: true,
          response: {
            // BFF 统一返回 { items, total }
            result: 'items',
            total: 'total',
            list: 'items',
          },
          showActiveMsg: true,
          showResponseMsg: false,
        },
        pagerConfig: {
          pageSize: 10,
          pageSizes: [10, 20, 30, 40, 50],
        },
        rowConfig: {
          isHover: true,
          isCurrent: false,
        },
        toolbarConfig: {
          custom: true,
          customOptions: { icon: 'vxe-icon-setting' },
          zoom: true,
          refresh: true,
          refreshOptions: { code: 'query' },
        },
        customConfig: {
          // 列设置是否持久化到 localStorage（需配合 grid id）
          storage: false,
        },
        round: true,
        showOverflow: true,
        size: 'medium',
      } as VxeTableGridOptions,
    });

    // 表格配置项可以用 cellRender: { name: 'CellImage' },
    vxeUI.renderer.add('CellImage', {
      renderTableDefault(renderOpts, params) {
        const { props } = renderOpts;
        const { column, row } = params;
        return h(Image, { src: row[column.field], ...props });
      },
    });

    // 表格配置项可以用 cellRender: { name: 'CellLink' },
    vxeUI.renderer.add('CellLink', {
      renderTableDefault(renderOpts) {
        const { props } = renderOpts;
        return h(
          Button,
          { size: 'small', type: 'link' },
          { default: () => props?.text },
        );
      },
    });
  },
  useVbenForm,
});

export const useVbenVxeGrid = <T extends Record<string, any>>(
  ...rest: Parameters<typeof useGrid<T, ComponentType, ComponentPropsMap>>
) => useGrid<T, ComponentType, ComponentPropsMap>(...rest);

export type * from '@vben/plugins/vxe-table';

/** 判断 vxe-table 复选框是否有选中行 */
export function vxeCheckboxChecked(
  tableApi: ReturnType<typeof useVbenVxeGrid>[1],
) {
  return (tableApi?.grid?.getCheckboxRecords?.()?.length ?? 0) > 0;
}

/** 把 vxe-table 排序参数转换为后端查询参数 */
export function addSortParams(
  params: Record<string, any>,
  sortList: VxeGridPropTypes.ProxyAjaxQuerySortCheckedParams[],
) {
  if (sortList.length === 0) {
    return;
  }
  params.orderByColumn = sortList.map((item) => item.field).join(',');
  params.isAsc = sortList.map((item) => item.order).join(',');
}
