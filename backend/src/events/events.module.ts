import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ChargerEventsGateway } from './charger-events.gateway';

@Global()
@Module({ imports: [JwtModule.register({})], providers: [ChargerEventsGateway], exports: [ChargerEventsGateway] })
export class EventsModule {}
