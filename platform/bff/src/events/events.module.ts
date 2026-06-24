import { Body, Controller, Get, Module, Post } from "@nestjs/common";
import { EventsService } from "./events.service.js";

@Controller("events")
class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get("status")
  status() {
    return this.events.status();
  }

  @Post("publish")
  publish(@Body() body: { subject: string; payload?: unknown }) {
    return this.events.publish(body.subject, body.payload ?? {});
  }
}

@Module({
  controllers: [EventsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
