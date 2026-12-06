import { Body, Controller, Delete, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { NotesService } from './notes.service';

@Controller('notes')
@UseGuards(JwtGuard)
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Post()
  create(
    @Req() req: any,
    @Body() body: { applicationId: string; content: string },
  ) {
    return this.notesService.create(req.user.sub, body.applicationId, body.content);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.notesService.remove(req.user.sub, id);
  }
}
