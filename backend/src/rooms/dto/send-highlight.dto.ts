import {
  IsString,
  IsInt,
  IsOptional,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { HighlightAreaDto, MAX_HIGHLIGHT_AREAS } from './highlight-area.dto';

export class SendHighlightDto {
  @IsString()
  roomId: string;

  @IsInt()
  @Min(0)
  page: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_HIGHLIGHT_AREAS)
  @ValidateNested({ each: true })
  @Type(() => HighlightAreaDto)
  coords: HighlightAreaDto[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  content?: string;
}
