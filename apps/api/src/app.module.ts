import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccessModule,
  ApplicationsModule,
  AuditModule,
  DecisioningModule,
  ProductsModule,
  ReportsModule,
} from '@whitebank/base';

import { SimulatedServicesModule } from './adapters/simulated-services.module';
import { AppController } from './app.controller';
import { databaseOptions } from './database';

@Module({
  imports: [
    // Loads apps/api/.env (see .env.example) into process.env for the whole app.
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({ useFactory: () => databaseOptions() }),
    SimulatedServicesModule,
    AccessModule,
    ProductsModule,
    DecisioningModule,
    ApplicationsModule,
    AuditModule,
    ReportsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
