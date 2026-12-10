import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChannels1796920462404 implements MigrationInterface {
  name = 'CreateChannels1796920462404';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "channels" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "handle" character varying(50) NOT NULL, "name" character varying(100) NOT NULL, "description" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_channels_handle" UNIQUE ("handle"), CONSTRAINT "REL_23dc7937150c9567d37869313c" UNIQUE ("user_id"), CONSTRAINT "PK_bc603823f3f741359c2339389f9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "channels" ADD CONSTRAINT "FK_23dc7937150c9567d37869313ce" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "channels" DROP CONSTRAINT "FK_23dc7937150c9567d37869313ce"`,
    );
    await queryRunner.query(`DROP TABLE "channels"`);
  }
}
