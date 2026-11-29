import { IsObject } from 'class-validator';




export class UpdatePreferencesDto {
    @IsObject({ message: 'preferences 必须是一个对象' })
    preferences: Record<string, unknown>;

}