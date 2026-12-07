import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuthTables1796601600000 implements MigrationInterface {
  name = 'CreateAuthTables1796601600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid PRIMARY KEY,
        "email" varchar(254) NOT NULL,
        "password_hash" varchar(255) NOT NULL,
        "email_confirmed_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL,
        "updated_at" timestamptz NOT NULL,
        CONSTRAINT "uq_users_email" UNIQUE ("email")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "channels" (
        "id" uuid PRIMARY KEY,
        "user_id" uuid NOT NULL,
        "name" varchar(50) NOT NULL,
        "created_at" timestamptz NOT NULL,
        CONSTRAINT "uq_channels_user_id" UNIQUE ("user_id"),
        CONSTRAINT "uq_channels_name" UNIQUE ("name"),
        CONSTRAINT "fk_channels_user_id" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "user_action_tokens" (
        "id" uuid PRIMARY KEY,
        "user_id" uuid NOT NULL,
        "type" varchar(32) NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "consumed_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL,
        CONSTRAINT "uq_user_action_tokens_hash" UNIQUE ("token_hash"),
        CONSTRAINT "fk_user_action_tokens_user_id" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_action_tokens_user_type" ON "user_action_tokens" ("user_id", "type")`,
    );

    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" uuid PRIMARY KEY,
        "user_id" uuid NOT NULL,
        "family_id" uuid NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL,
        CONSTRAINT "uq_refresh_tokens_hash" UNIQUE ("token_hash"),
        CONSTRAINT "fk_refresh_tokens_user_id" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_refresh_tokens_family_id" ON "refresh_tokens" ("family_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(`DROP TABLE "user_action_tokens"`);
    await queryRunner.query(`DROP TABLE "channels"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
