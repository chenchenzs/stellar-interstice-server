import { Global, Module } from "@nestjs/common";
import { databaseProviders } from "./database.providers.js";
import { DatabaseService } from "./database.service.js";
import { PG_POOL } from "./database.constants.js";

@Global()
@Module({
  providers: [...databaseProviders, DatabaseService],
  exports: [PG_POOL, DatabaseService],
})
export class DatabaseModule {}