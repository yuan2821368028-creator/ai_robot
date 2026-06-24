/**
 * wecom-bot 运行配置:全部从 env 读取,绝不硬编码任何密钥。
 * 解密相关(WECOM_DATA_DIR / WECOM_KEY_FILE)与 LLM 相关(LLM_*)两组。
 */

/** 含 message.db / user.db 的本地企微数据目录。解密读消息的源。 */
export const WECOM_DATA_DIR = process.env.WECOM_DATA_DIR ?? "";

/** 解密 key 文件路径,文件内容为 hex 字符串。运行时读取,不入库、不打印。 */
export const WECOM_KEY_FILE = process.env.WECOM_KEY_FILE ?? "";

/** LLM 网关 base url(OpenAI 兼容)。 */
export const LLM_BASE_URL = process.env.LLM_BASE_URL ?? "https://apikey.tgjqr.com/v1";

/** LLM API key。无默认值——必须由 env 注入。 */
export const LLM_API_KEY = process.env.LLM_API_KEY ?? "";

/** 默认模型名。 */
export const LLM_MODEL = process.env.LLM_MODEL ?? "gpt-5.5";

export const config = {
  WECOM_DATA_DIR,
  WECOM_KEY_FILE,
  LLM_BASE_URL,
  LLM_API_KEY,
  LLM_MODEL,
} as const;

export type Config = typeof config;
