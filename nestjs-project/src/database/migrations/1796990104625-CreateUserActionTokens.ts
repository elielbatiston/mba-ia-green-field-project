import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserActionTokens1796990104625 implements MigrationInterface {
  name = 'CreateUserActionTokens1796990104625';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."user_action_token_type" AS ENUM('email_confirmation', 'password_reset')`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_action_tokens" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "type" "public"."user_action_token_type" NOT NULL, "token_hash" character(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_user_action_tokens_token_hash" UNIQUE ("token_hash"), CONSTRAINT "PK_3fe457e48a7639e0ab797d39677" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c86d7b22aa3f54b2c46ed6173a" ON "user_action_tokens" ("expires_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bea0aa95016d1a69959fe17230" ON "user_action_tokens" ("user_id", "type") `,
    );
    await queryRunner.query(
      `ALTER TABLE "user_action_tokens" ADD CONSTRAINT "FK_c89ce1d0dbf25de7c2a664f8232" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_action_tokens" DROP CONSTRAINT "FK_c89ce1d0dbf25de7c2a664f8232"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bea0aa95016d1a69959fe17230"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c86d7b22aa3f54b2c46ed6173a"`,
    );
    await queryRunner.query(`DROP TABLE "user_action_tokens"`);
    await queryRunner.query(`DROP TYPE "public"."user_action_token_type"`);
  }
}
