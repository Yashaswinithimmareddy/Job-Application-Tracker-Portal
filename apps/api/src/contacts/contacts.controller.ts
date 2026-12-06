import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { ContactsService } from './contacts.service';

@Controller('contacts')
@UseGuards(JwtGuard)
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  list(@Req() req: any) {
    return this.contactsService.list(req.user.sub);
  }

  @Post()
  create(
    @Req() req: any,
    @Body()
    body: {
      name: string;
      companyName?: string;
      email?: string;
      phone?: string;
      title?: string;
      notes?: string;
    },
  ) {
    return this.contactsService.create(req.user.sub, body);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.contactsService.remove(req.user.sub, id);
  }
}
