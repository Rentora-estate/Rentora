import {
  SubscripptionPlanEnum,
  SubscriptionStatusEnum,
  User,
} from '@app/common-rentora';

import { SubscriptionConfig } from '@app/common-rentora/database/entity/subscription-config';
import { UserSubscription } from '@app/common-rentora/database/entity/subscription-plan';

import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import { MoreThan, Repository } from 'typeorm';

@Injectable()
export class SubscriptionService {
  constructor(
    @InjectRepository(UserSubscription)
    private readonly userSubscriptionRepo: Repository<UserSubscription>,

    @InjectRepository(SubscriptionConfig)
    private readonly subscriptionConfigRepo: Repository<SubscriptionConfig>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

  ) {}

  async getUserPlan(userId: number): Promise<SubscripptionPlanEnum> {
    const subscription = await this.userSubscriptionRepo.findOne({
      where: {
        user: { id: userId },
        status: SubscriptionStatusEnum.ACTIVE,
        expiresAt: MoreThan(new Date()),
      },
      order: {
        createdAt: 'DESC',
      },
    });

    return subscription?.plan ?? SubscripptionPlanEnum.FREE;
  }

  async getAllPlans() {
    return this.subscriptionConfigRepo.find({
      order: {
        price: 'ASC',
      },
    });
  }

  async getPlanConfig(
    plan: SubscripptionPlanEnum,
  ): Promise<SubscriptionConfig> {
    const config = await this.subscriptionConfigRepo.findOne({
      where: { plan },
    });

    if (!config) {
      throw new InternalServerErrorException(
        `Subscription config for ${plan} not found`,
      );
    }

    return config;
  }

  async getUserConfig(userId: number): Promise<SubscriptionConfig> {
    const plan = await this.getUserPlan(userId);

    return this.getPlanConfig(plan);
  }

  async getMySubscription(userId: number) {
    const subscription = await this.userSubscriptionRepo.findOne({
      where: {
        user: { id: userId },
        status: SubscriptionStatusEnum.ACTIVE,
        expiresAt: MoreThan(new Date()),
      },
      order: {
        createdAt: 'DESC',
      },
    });

    if (!subscription) {
      const config = await this.getPlanConfig(SubscripptionPlanEnum.FREE);

      const user = await this.userRepo.findOne({
        where: { id: userId },
        select: {
          id: true,
          boopsCount: true,
        },
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      return {
        plan: SubscripptionPlanEnum.FREE,
        status: SubscriptionStatusEnum.ACTIVE,
        autoRenew: false,
        startedAt: null,
        expiresAt: null,
        boopsCount: user.boopsCount ?? 0,
        config,
      };
    }

    const [config, user] = await Promise.all([
      this.getPlanConfig(subscription.plan),

      this.userRepo.findOne({
        where: { id: userId },
        select: {
          id: true,
          boopsCount: true,
        },
      }),
    ]);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      id: subscription.id,
      plan: subscription.plan,
      status: subscription.status,
      autoRenew: subscription.autoRenew,
      startedAt: subscription.startedAt,
      expiresAt: subscription.expiresAt,
      boopsCount: user.boopsCount ?? 0,
      config,
    };
  }

}
