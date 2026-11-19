import { Controller, Get, UseGuards } from '@nestjs/common'
import { AuthGuard, AuthUser } from '@app/common-rentora';
import { SubscriptionService } from './subscription.service';

@Controller('subscription')
export class SubscriptionController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
  ) {}

  @Get('plans')
  getAllPlans() {
    return this.subscriptionService.getAllPlans();
  }

  @UseGuards(AuthGuard)
  @Get('me')
  getMySubscription(@AuthUser('id') userId: number) {
    return this.subscriptionService.getMySubscription(userId);
  }
}
