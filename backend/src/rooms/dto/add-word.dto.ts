import {
  IsString,
  IsInt,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { HighlightAreaDto, MAX_HIGHLIGHT_AREAS } from './highlight-area.dto';

export class AddWordDto {
  @IsString()
  roomId: string;

  @IsString()
  @MaxLength(100)
  term: string;

  @IsInt()
  @Min(0)
  page: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_HIGHLIGHT_AREAS)
  @ValidateNested({ each: true })
  @Type(() => HighlightAreaDto)
  coords: HighlightAreaDto[];
}
