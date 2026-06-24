/**
 * sdk-file：对象存储门面。
 * 实际由平台 BFF 的 FilesService 走 S3/SeaweedFS 预签名，SDK 只定义端口契约。
 */

export interface PresignUploadInput {
  filename: string;
  contentType?: string;
  size?: number;
}
export interface PresignUploadResult {
  /** 预签名 PUT 地址 */
  url: string;
  /** 文件对象 ID（上传完成后用于 complete / download） */
  objectId: string;
}

/** 由平台宿主注入的文件端口。 */
export interface FilePort {
  presignUpload(input: PresignUploadInput): Promise<PresignUploadResult>;
  /** 标记上传完成（落库可见） */
  complete(objectId: string): Promise<void>;
  /** 预签名下载地址 */
  presignDownload(objectId: string): Promise<{ url: string }>;
}
