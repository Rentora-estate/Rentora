
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
} from 'typeorm';

import { Base } from './base';
import { User } from './user';

@Entity('oauth_accounts')
@Index(['provider', 'providerUserId'], {
  unique: true,
})
export class OAuthAccount extends Base {
  @Column({
    type: 'varchar',
    length: 30,
  })
  provider: string;

  @Column({
    name: 'provider_user_id',
    type: 'varchar',
    length: 255,
  })
  providerUserId: string;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
