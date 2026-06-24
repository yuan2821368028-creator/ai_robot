import { Body, Controller, Get, Module, Post } from "@nestjs/common";
import { NotifyService } from "./notify.service.js";

@Controller("notifications")
class NotifyController {
  constructor(private readonly notify: NotifyService) {}

  @Get()
  list() {
    return this.notify.list();
  }

  @Post()
  send(@Body() body: { channel?: string; recipient: string; title?: string; body: string }) {
    return this.notify.send(body);
  }
}

@Module({
  controllers: [NotifyController],
  providers: [NotifyService],
  exports: [NotifyService],
})
export class NotifyModule {}
