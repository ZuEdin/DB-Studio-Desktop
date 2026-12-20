import React from 'react';
import { useTranslation } from 'react-i18next';

interface CanvasGridProps {
  gridSize?: number;
  showGrid?: boolean;
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export const CanvasGrid: React.FC<CanvasGridProps> = ({
  showGrid = true,
  children,
  className = '',
  id = 'canvas_grid_container',
}) => {
  const { t } = useTranslation();
  return (
    <div
      id={id}
      aria-label={t('small_mod.shared_ui.canvas_aria')}
      className={`relative w-full h-full min-h-[500px] ${showGrid ? 'bg-slate-50 border border-slate-200/80' : 'bg-white'} overflow-auto select-none ${className}`}
    >
      {children}
    </div>
  );
};
