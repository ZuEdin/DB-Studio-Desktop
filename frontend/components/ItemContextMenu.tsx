import { useTranslation } from 'react-i18next';
import React from "react";
import {
  Eye,
  Download,
  Edit3,
  Trash2,
  Sheet,
  FileText,
  Layout,
  PieChart,
  GitFork,
  Copy,
} from "lucide-react";

interface ItemContextMenuProps {
  x: number;
  y: number;
  itemType: "table" | "query" | "report" | "form" | "chart" | "workflow" | "page";
  onAction: (
    action: "view" | "view_data" | "export" | "rename" | "duplicate" | "delete",
  ) => void;
}

export const ItemContextMenu: React.FC<ItemContextMenuProps> = ({
  x,
  y,
  itemType,
  onAction,
}) => {
  const { t } = useTranslation();
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [position, setPosition] = React.useState({ top: y, left: x });

  React.useEffect(() => {
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      
      let newTop = y;
      let newLeft = x;

      if (y + rect.height > viewportHeight - 10) {
        newTop = Math.max(10, y - rect.height);
      }
      
      if (x + rect.width > viewportWidth - 10) {
        newLeft = Math.max(10, viewportWidth - rect.width - 10);
      }

      setPosition({ top: newTop, left: newLeft });
    }
  }, [x, y]);

  return (
    <div
      ref={menuRef}
      style={{ top: position.top, left: position.left }}
      className="fixed z-50 bg-white border border-slate-300 rounded-md shadow-lg text-sm py-1 animate-in fade-in-25 w-48"
      onClick={(e) => e.stopPropagation()}
    >
      {itemType === "report" ? (
        <>
          <button
            onClick={() => onAction("view_data")}
            className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
          >
            <FileText size={14} />
            <span>{t('sharedBtns.reportPreview')}</span>
          </button>
          <button
            onClick={() => onAction("view")}
            className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
          >
            <Eye size={14} />
            <span>{t('statusbar.design_view')}</span>
          </button>
        </>
      ) : itemType === "form" ? (
        <>
          <button
            onClick={() => onAction("view_data")}
            className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
          >
            <Layout size={14} />
            <span>{t('statusbar.form_view')}</span>
          </button>
          <button
            onClick={() => onAction("view")}
            className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
          >
            <Eye size={14} />
            <span>{t('statusbar.design_view')}</span>
          </button>
        </>
      ) : itemType === "chart" ? (
        <button
          onClick={() => onAction("view")}
          className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
        >
          <PieChart size={14} />
          <span>{t('backstage.nav.open')}</span>
        </button>
      ) : itemType === "workflow" ? (
        <button
          onClick={() => onAction("view")}
          className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
        >
          <GitFork size={14} />
          <span>{t('sharedBtns.workflowDesigner')}</span>
        </button>
      ) : itemType === "page" ? (
        <button
          onClick={() => onAction("view")}
          className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
        >
          <Layout size={14} />
          <span>{t('pages.designer.title')}</span>
        </button>
      ) : (
        <>
          <button
            onClick={() => onAction("view_data")}
            className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
          >
            <Sheet size={14} />
            <span>{t('sharedBtns.showData')}</span>
          </button>
          <button
            onClick={() => onAction("view")}
            className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
          >
            <Eye size={14} />
            <span>{t('statusbar.design_view')}</span>
          </button>
        </>
      )}
      <button
        onClick={() => onAction("export")}
        className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
      >
        <Download size={14} />
        <span>{t('tools.common.export')}</span>
      </button>
      <button
        onClick={() => onAction("rename")}
        className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
      >
        <Edit3 size={14} />
        <span>{t('backstage.home.row_rename')}</span>
      </button>
      <button
        onClick={() => onAction("duplicate")}
        className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-slate-100 text-slate-800"
      >
        <Copy size={14} />
        <span>{t('backstage.home.row_duplicate')}</span>
      </button>
      <div className="my-1 border-t border-slate-200"></div>
      <button
        onClick={() => onAction("delete")}
        className="flex items-center gap-2 w-full px-3 py-1.5 hover:bg-red-50 text-red-600"
      >
        <Trash2 size={14} />
        <span>{t('backstage.home.row_delete')}</span>
      </button>
    </div>
  );
};
