import { Body, Controller, ForbiddenException, Get, Param, Put } from "@nestjs/common";
import { CurrentPrincipal } from "../auth/principal.decorator.js";
import type { Principal } from "../auth/token.js";
import { ConfigService } from "./config.service.js";

function requireAdmin(p: Principal) {
  if (!p.roles.includes("admin")) throw new ForbiddenException("需要 admin 角色");
}

@Controller()
export class ConfigController {
  constructor(private readonly cfg: ConfigService) {}

  @Get("flags")
  flags() {
    return this.cfg.listFlags();
  }

  @Put("flags/:key")
  setFlag(
    @CurrentPrincipal() p: Principal,
    @Param("key") key: string,
    @Body() body: { enabled: boolean; description?: string },
  ) {
    requireAdmin(p);
    return this.cfg.setFlag(key, !!body.enabled, body.description);
  }

  @Get("config")
  config() {
    return this.cfg.listConfig();
  }

  @Get("config/:key")
  async getOne(@Param("key") key: string) {
    return { key, value: await this.cfg.getConfig(key) };
  }

  @Put("config/:key")
  async setOne(
    @CurrentPrincipal() p: Principal,
    @Param("key") key: string,
    @Body() body: { value: unknown; description?: string },
  ) {
    requireAdmin(p);
    await this.cfg.setConfig(key, body.value, body.description);
    return { key, value: body.value };
  }
}
