import { ForbiddenException, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Principal } from "../auth/token.js";
import { sql } from "../db/pg.js";
import { ensureCoreSchema } from "../db/migrate.js";
import { BUCKET, ensureBucket, s3, s3Presign } from "./s3.js";

const EXPIRES = 900; // 15 分钟

/** 平台文件服务：对象存 SeaweedFS，元数据存平台库；上传/下载走预签名 URL。 */
@Injectable()
export class FilesService implements OnModuleInit {
  async onModuleInit() {
    await ensureCoreSchema();
    await ensureBucket();
  }

  /** 申请上传：建元数据 + 返回预签名 PUT URL，客户端直传 SeaweedFS。 */
  async presignUpload(p: Principal, body: { filename: string; contentType?: string; size?: number }) {
    const tenant = p.tenantId ?? "default";
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.file_object (bucket, object_key, filename, content_type, size, owner, tenant_id)
      values (${BUCKET}, '', ${body.filename}, ${body.contentType ?? null}, ${body.size ?? null}, ${p.sub}, ${tenant})
      returning id
    `;
    const objectKey = `${tenant}/${row!.id}/${body.filename}`;
    await sql`update platform_core.file_object set object_key = ${objectKey} where id = ${row!.id}`;
    const uploadUrl = await getSignedUrl(
      s3Presign,
      new PutObjectCommand({ Bucket: BUCKET, Key: objectKey, ContentType: body.contentType }),
      { expiresIn: EXPIRES },
    );
    return { id: row!.id, objectKey, uploadUrl, expiresIn: EXPIRES };
  }

  /** 上传完成回执：标记 uploaded。仅上传者本人可确认自己的文件（防越权标记他人文件）。 */
  async complete(p: Principal, id: string) {
    const [f] = await sql<{ object_key: string }[]>`
      select object_key from platform_core.file_object
      where id = ${id} and tenant_id = ${p.tenantId ?? "default"} and owner = ${p.sub}
    `;
    if (!f) throw new NotFoundException("文件不存在或无权操作");
    let size: number | null = null;
    try {
      const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: f.object_key }));
      size = head.ContentLength ?? null;
    } catch {
      /* 对象未就绪 */
    }
    await sql`update platform_core.file_object set uploaded = true, size = coalesce(${size}, size) where id = ${id}`;
    return { id, uploaded: true, size };
  }

  /** 下载：返回预签名 GET URL。限同租户；并按文档密级×角色门控（confidentiality 由业务模块盖章，null=不受限）。 */
  async download(p: Principal, id: string) {
    const [f] = await sql<{ object_key: string; filename: string; confidentiality: string | null }[]>`
      select object_key, filename, confidentiality from platform_core.file_object
      where id = ${id} and tenant_id = ${p.tenantId ?? "default"}
    `;
    if (!f) throw new NotFoundException("文件不存在或无权访问");
    // 密级门控：pm_pmo 需 PM/PMO/领导/admin；leader_pmo 需 PMO/领导/admin。null/project/其它=不受限（向后兼容）。
    if (f.confidentiality === "pm_pmo" || f.confidentiality === "leader_pmo") {
      const roles = p.roles ?? [];
      const ok =
        roles.includes("admin") ||
        roles.includes("pms-leader") ||
        roles.includes("pms-pmo") ||
        (f.confidentiality === "pm_pmo" && roles.includes("pms-pm"));
      if (!ok) throw new ForbiddenException("无权下载该密级文档");
    }
    const url = await getSignedUrl(
      s3Presign,
      new GetObjectCommand({ Bucket: BUCKET, Key: f.object_key }),
      { expiresIn: EXPIRES },
    );
    return { url, filename: f.filename, expiresIn: EXPIRES };
  }

  async list(p: Principal) {
    return sql`
      select f.id, f.filename, f.content_type as "contentType", f.size, f.uploaded, f.owner,
             u.name as "ownerName",
             to_char(f.created_at,'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.file_object f
      left join platform_core.app_user u on u.logto_id = f.owner
      where f.tenant_id = ${p.tenantId ?? "default"}
      order by f.created_at desc limit 200
    `;
  }

  /** 删除文件：仅上传者本人或 admin 可删；同租户。清对象 + 元数据。 */
  async delete(p: Principal, id: string) {
    const [f] = await sql<{ object_key: string; owner: string }[]>`
      select object_key, owner from platform_core.file_object
      where id = ${id} and tenant_id = ${p.tenantId ?? "default"}
    `;
    if (!f) throw new NotFoundException("文件不存在");
    if (f.owner !== p.sub && !p.roles.includes("admin")) {
      throw new ForbiddenException("只能删除本人上传的文件");
    }
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: f.object_key }));
    } catch {
      /* 对象可能不存在，忽略 */
    }
    await sql`delete from platform_core.file_object where id = ${id}`;
    return { id, deleted: true };
  }
}
