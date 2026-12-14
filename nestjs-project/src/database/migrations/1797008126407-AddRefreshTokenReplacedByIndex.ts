import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRefreshTokenReplacedByIndex1797008126407 implements MigrationInterface {
  name = 'AddRefreshTokenReplacedByIndex1797008126407';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_860225ddfe4588a6d26e31b0c2" ON "refresh_tokens" ("replaced_by_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_860225ddfe4588a6d26e31b0c2"`,
    );
  }
}
