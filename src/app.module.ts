import { Module } from '@nestjs/common';
import { ProzorroModule } from './prozorro/prozorro.module';

@Module({
  imports: [ProzorroModule],
})
export class AppModule {}
