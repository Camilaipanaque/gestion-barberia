import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountlessProfessionalsAndFeedback1793307000000 implements MigrationInterface {
  name = 'AccountlessProfessionalsAndFeedback1793307000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `professionals` ADD COLUMN `display_name` varchar(120) NULL AFTER `user_id`',
    );
    await queryRunner.query(
      'UPDATE `professionals` p JOIN `users` u ON u.id = p.user_id SET p.display_name = u.full_name WHERE p.display_name IS NULL',
    );
    await queryRunner.query(
      'ALTER TABLE `professionals` MODIFY COLUMN `display_name` varchar(120) NOT NULL, MODIFY COLUMN `user_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL',
    );
    await queryRunner.query(`
      CREATE TABLE customer_feedback (
        id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        client_id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        submitted_by_user_id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        type enum('opinion','suggestion','complaint') NOT NULL,
        rating tinyint unsigned NULL,
        subject varchar(160) NULL,
        message varchar(3000) NOT NULL,
        status enum('pending_approval','approved','rejected','received','in_review','resolved') NOT NULL,
        response text NULL,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_at datetime NULL,
        reviewed_by_user_id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
        responded_at datetime NULL,
        responded_by_user_id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
        PRIMARY KEY (id),
        KEY idx_feedback_client_date (client_id, created_at),
        KEY idx_feedback_queue (type, status, created_at),
        CONSTRAINT fk_feedback_client FOREIGN KEY (client_id) REFERENCES clients (id) ON DELETE RESTRICT,
        CONSTRAINT fk_feedback_submitter FOREIGN KEY (submitted_by_user_id) REFERENCES users (id) ON DELETE RESTRICT,
        CONSTRAINT fk_feedback_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT fk_feedback_responder FOREIGN KEY (responded_by_user_id) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT chk_feedback_rating CHECK ((type = 'opinion' AND rating BETWEEN 1 AND 5) OR (type IN ('suggestion','complaint') AND rating IS NULL)),
        CONSTRAINT chk_feedback_status CHECK ((type = 'opinion' AND status IN ('pending_approval','approved','rejected')) OR (type IN ('suggestion','complaint') AND status IN ('received','in_review','resolved')))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count: feedbackCount }] = await queryRunner.query(
      'SELECT COUNT(*) AS count FROM `customer_feedback`',
    );
    const [{ count: unlinkedProfessionalCount }] = await queryRunner.query(
      'SELECT COUNT(*) AS count FROM `professionals` WHERE `user_id` IS NULL',
    );
    if (Number(feedbackCount) > 0 || Number(unlinkedProfessionalCount) > 0) {
      throw new Error(
        'Rollback refused: feedback or accountless professional records would be lost.',
      );
    }
    await queryRunner.query('DROP TABLE `customer_feedback`');
    await queryRunner.query(
      'ALTER TABLE `professionals` MODIFY COLUMN `user_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL',
    );
    await queryRunner.query('ALTER TABLE `professionals` DROP COLUMN `display_name`');
  }
}
