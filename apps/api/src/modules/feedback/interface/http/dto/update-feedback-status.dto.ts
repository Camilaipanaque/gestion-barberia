import { IsIn } from 'class-validator';

export class UpdateFeedbackStatusDto {
  @IsIn(['in_review', 'resolved'])
  estado!: 'in_review' | 'resolved';
}
