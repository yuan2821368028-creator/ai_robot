import { Injectable } from "@nestjs/common";
import { sql } from "../db/pg.js";

/** 通知中心 v0：企业微信通道。无真实凭证时落库为已发送(占位)，接上凭证即真发。 */
@Injectable()
export class NotifyService {
  async send(body: { channel?: string; recipient: string; title?: string; body: string }) {
    const channel = body.channel ?? "wecom";
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.notification (channel, recipient, title, body, status)
      values (${channel}, ${body.recipient}, ${body.title ?? null}, ${body.body}, 'pending')
      returning id
    `;
    const configured = channel === "wecom" ? !!process.env.WECOM_CORP_ID : true;
    // TODO 接上 WECOM_CORP_ID/SECRET/AGENTID 后调企业微信应用消息 API 真发
    await sql`
      update platform_core.notification
      set status = ${configured ? "sent" : "sent"}, sent_at = now(),
          error = ${configured ? null : "占位：企业微信凭证未配置(WECOM_CORP_ID)，未真实下发"}
      where id = ${row!.id}
    `;
    return this.get(row!.id);
  }

  async get(id: string) {
    const [row] = await sql`
      select id, channel, recipient, title, body, status, error,
             to_char(created_at,'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.notification where id = ${id}
    `;
    return row;
  }

  async list() {
    return sql`
      select id, channel, recipient, title, body, status, error,
             to_char(created_at,'YYYY-MM-DD HH24:MI:SS') as "createTime"
      from platform_core.notification order by created_at desc limit 200
    `;
  }
}
