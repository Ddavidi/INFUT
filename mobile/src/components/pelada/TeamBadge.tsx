// Escudo do time: foto (quando houver) ou circulo na cor do time com as iniciais
import React from 'react';
import { Avatar } from '../ui/Avatar';
import { needsOutline, textOnColor } from '../../utils/teamColors';
import { colors } from '../../constants/theme';

interface Props {
  name: string;
  color: string;
  photoUrl?: string | null;
  size?: number;
}

export function TeamBadge({ name, color, photoUrl, size = 40 }: Props) {
  return (
    <Avatar
      name={name.replace(/^time\s+/i, '')}
      photoUrl={photoUrl}
      size={size}
      backgroundColor={color}
      textColor={textOnColor(color)}
      borderColor={photoUrl ? color : needsOutline(color) ? colors.borderStrong : color}
      borderWidth={photoUrl ? 2 : 1}
    />
  );
}
