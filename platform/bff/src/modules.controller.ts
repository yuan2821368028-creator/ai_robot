import { Controller, Get } from "@nestjs/common";
import { getRegistry } from "./modules/registry.js";
import { ConfigService } from "./config/config.service.js";

@Controller("modules")
export class ModulesController {
  constructor(private readonly cfg: ConfigService) {}

  /** 门户外壳据此渲染导航、加载 remote。feature flag 关闭的模块对线上隐身（不下发）。 */
  @Get()
  async list() {
    const all = await getRegistry();
    const flags = await this.cfg.enabledMap(all.map((m) => m.featureFlag));
    return all.filter((m) => flags[m.featureFlag]);
  }
}
