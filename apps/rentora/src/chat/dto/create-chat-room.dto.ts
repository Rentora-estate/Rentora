import { IsInt, IsPositive } from 'class-validator';

export class CreateChatRoomDto {
  @IsInt()
  @IsPositive()
  propertyId: number;
}
