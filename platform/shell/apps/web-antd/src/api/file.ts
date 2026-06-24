/**
 * 平台文件门面：presign → 直传 SeaweedFS → complete。
 * 对象存 SeaweedFS、元数据存平台库；BFF 只签 URL 不中转文件流。
 * 业务模块（PMS 文档/图纸、HR 文档）经此一站式上传，无需各自实现。
 */
import { requestClient } from '#/api/request';

export interface UploadedFile {
  id: string;
  filename: string;
  size?: number;
}

/**
 * 一站式上传：申请预签名 → PUT 直传 → 标记完成。
 * 返回文件对象 id（业务侧存这个 id，下载时换预签名 URL）。
 */
export async function uploadFile(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<UploadedFile> {
  const pre = await requestClient.post<{ id: string; uploadUrl: string }>(
    '/files/presign',
    {
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
    },
  );

  await putWithProgress(pre.uploadUrl, file, onProgress);
  await requestClient.post(`/files/${pre.id}/complete`, {});

  return { id: pre.id, filename: file.name, size: file.size };
}

/** 取下载用的预签名 URL（短时效）。 */
export async function getDownloadUrl(id: string): Promise<string> {
  const res = await requestClient.get<{ url: string }>(`/files/${id}/download`);
  return res.url;
}

/** 直接在新标签打开/下载文件。 */
export async function openFile(id: string): Promise<void> {
  const url = await getDownloadUrl(id);
  window.open(url, '_blank');
}

/** 删除文件(对象 + 元数据)。仅上传者本人或 admin 可删,后端校验。 */
export async function deleteFile(id: string): Promise<void> {
  await requestClient.delete(`/files/${id}`);
}

// PUT 直传，带进度（XHR 才能拿到 upload.onprogress）。
function putWithProgress(
  url: string,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader(
      'Content-Type',
      file.type || 'application/octet-stream',
    );
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`上传失败 ${xhr.status}`));
    xhr.onerror = () => reject(new Error('上传失败：网络错误'));
    xhr.send(file);
  });
}
