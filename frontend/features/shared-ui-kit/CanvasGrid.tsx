import React from 'react';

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
  return (
    <div
      id={id}
      className={`relative w-full h-full min-h-[500px] ${showGrid ? 'bg-slate-50 border border-slate-200/80' : 'bg-white'} overflow-auto select-none ${className}`}
    >
      {children}
    </div>
  );
};
