import { CreateBucketCommand, HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

/** SeaweedFS（S3 兼容）客户端。预签名 URL 直传/直下，BFF 不中转文件流。 */
export const BUCKET = process.env.S3_BUCKET ?? "erp-files";

const COMMON = {
  region: process.env.S3_REGION ?? "us-east-1",
  forcePathStyle: true as const,
  // SDK v3 默认给请求加 CRC32/MD5 校验并签入 URL，S3 兼容存储(SeaweedFS)直传会 BadDigest。
  // 仅在必要时计算，使预签名 URL 不强制客户端带 checksum。
  requestChecksumCalculation: "WHEN_REQUIRED" as const,
  responseChecksumValidation: "WHEN_REQUIRED" as const,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? "erp_s3_admin",
    secretAccessKey: process.env.S3_SECRET_KEY ?? "change_me_s3_secret",
  },
};

// 内网端点：BFF 自身的 bucket/head 等操作直连 SeaweedFS。
export const s3 = new S3Client({
  ...COMMON,
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:8333",
});

// 公网端点：预签名上传/下载 URL 必须对浏览器可达(经 nginx /erp-files/ 反代到 SeaweedFS)。
// 未配 S3_PUBLIC_ENDPOINT 时回落到内网端点(本地开发直传)。
export const s3Presign = new S3Client({
  ...COMMON,
  endpoint:
    process.env.S3_PUBLIC_ENDPOINT ??
    process.env.S3_ENDPOINT ??
    "http://localhost:8333",
});

export async function ensureBucket(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: BUCKET }));
  } catch {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
    } catch {
      /* 已存在或并发创建，忽略 */
    }
  }
}
