import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { CurrentPrincipal } from "../auth/principal.decorator.js";
import type { Principal } from "../auth/token.js";
import { FilesService } from "./files.service.js";

@Controller("files")
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get()
  list(@CurrentPrincipal() p: Principal) {
    return this.files.list(p);
  }

  @Post("presign")
  presign(@CurrentPrincipal() p: Principal, @Body() body: { filename: string; contentType?: string; size?: number }) {
    return this.files.presignUpload(p, body);
  }

  @Post(":id/complete")
  complete(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    return this.files.complete(p, id);
  }

  @Get(":id/download")
  download(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    return this.files.download(p, id);
  }

  @Delete(":id")
  remove(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    return this.files.delete(p, id);
  }
}
