import { IsIn } from 'class-validator';

export class ModerateFeedbackDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';
}
