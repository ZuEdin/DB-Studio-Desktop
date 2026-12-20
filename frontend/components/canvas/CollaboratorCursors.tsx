import React, { useEffect, useState } from 'react';
import { MousePointer2 } from 'lucide-react';
import { TableNode } from '../../types/index';
import { collabSocketService, RemoteCursorState } from '../../services/collabSocketService';

interface CollaboratorCursorsProps {
  nodes?: TableNode[];
}

export const CollaboratorCursors: React.FC<CollaboratorCursorsProps> = () => {
  const [cursors, setCursors] = useState<Record<string, RemoteCursorState>>({});

  useEffect(() => {
    return collabSocketService.subscribeCursors(setCursors);
  }, []);

  const entries = Object.entries(cursors);
  if (entries.length === 0) return null;

  return (
    <>
      {entries.map(([id, cursor]) => (
        <div
          key={id}
          className="absolute pointer-events-none transition-all duration-75 ease-out z-40 select-none"
          style={{ left: cursor.x, top: cursor.y }}
        >
          <MousePointer2
            size={18}
            style={{ color: cursor.color, fill: cursor.color }}
            strokeWidth={2}
          />
          <div
            className="ml-3.5 mt-2.5 px-1.5 py-0.5 rounded text-[9px] font-bold text-white shadow-md flex flex-col min-w-[70px] leading-none border border-white/20"
            style={{ backgroundColor: cursor.color }}
          >
            <span className="font-sans font-bold">{cursor.name}</span>
            {cursor.currentAction && (
              <span className="text-[7px] font-normal opacity-90 truncate max-w-[120px] mt-0.5">
                {cursor.currentAction}
              </span>
            )}
          </div>
        </div>
      ))}
    </>
  );
};
