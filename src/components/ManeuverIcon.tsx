import React from 'react';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  GitMerge,
  Navigation,
  RotateCcw,
  RotateCw,
  Undo2,
} from 'lucide-react';
import type { ManeuverIconKind } from '../types/darb';

interface ManeuverIconProps {
  kind: ManeuverIconKind;
  className?: string;
}

export const ManeuverIcon: React.FC<ManeuverIconProps> = ({ kind, className = 'w-6 h-6' }) => {
  switch (kind) {
    case 'turn_right':
    case 'turn_slight_right':
    case 'turn_sharp_right':
      return <CornerUpRight className={className} aria-hidden="true" />;
    case 'turn_left':
    case 'turn_slight_left':
    case 'turn_sharp_left':
      return <CornerUpLeft className={className} aria-hidden="true" />;
    case 'uturn':
      return <Undo2 className={className} aria-hidden="true" />;
    case 'roundabout':
      return <RotateCw className={className} aria-hidden="true" />;
    case 'merge':
      return <GitMerge className={className} aria-hidden="true" />;
    case 'depart':
      return <Navigation className={className} aria-hidden="true" />;
    case 'arrive':
      return <Flag className={className} aria-hidden="true" />;
    case 'straight':
    default:
      return <ArrowUp className={className} aria-hidden="true" />;
  }
};

export const ResetCompassIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <RotateCcw className={className} aria-hidden="true" />
);
