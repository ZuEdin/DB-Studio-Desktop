import { AccessFormControl, AccessFormMetadata } from './accessMetadataTypes';

/**
 * Ready-to-copy VBA macro for Microsoft Access (Windows).
 * Exports all forms in the open .accdb/.mdb database to plain-text .txt files
 * that DB Studio Pro can import on Windows (without Access), macOS, and Linux.
 */
export const ACCESS_SAVE_AS_TEXT_VBA_SNIPPET = `Public Sub ExportAllFormsForDBStudio()
    Dim frm As AccessObject
    Dim exportDir As String
    exportDir = CurrentProject.Path & "\\dbstudio_forms\\"
    If Dir(exportDir, vbDirectory) = "" Then MkDir exportDir
    For Each frm In CurrentProject.AllForms
        Application.SaveAsText acForm, frm.Name, exportDir & frm.Name & ".txt"
    Next frm
    MsgBox "Formulare exportiert nach: " & exportDir, vbInformation
End Sub`;

const BLOCK_TYPE_TO_CONTROL_TYPE: Record<string, number> = {
  label: 100,
  rectangle: 101,
  line: 102,
  image: 103,
  commandbutton: 104,
  optionbutton: 105,
  checkbox: 106,
  optiongroup: 107,
  boundobjectframe: 108,
  textbox: 109,
  listbox: 110,
  combobox: 111,
  subform: 112,
  tab: 123,
  page: 124,
};

const FORM_EVENT_KEYS = new Set([
  'OnLoad',
  'OnOpen',
  'OnCurrent',
  'BeforeUpdate',
  'AfterUpdate',
  'OnClose',
]);

const CONTROL_EVENT_KEYS = new Set([
  'OnClick',
  'AfterUpdate',
  'BeforeUpdate',
  'OnChange',
  'OnDblClick',
]);

interface BlockNode {
  kind: string;
  props: Record<string, string>;
  children: BlockNode[];
}

function unquoteAccessString(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed
      .slice(1, -1)
      .replace(/""/g, '"')
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n');
  }
  return trimmed;
}

function twipsToPx(raw: string | undefined, min = 0): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.round(n / 15));
}

function parseBlockTree(content: string): BlockNode {
  const root: BlockNode = { kind: 'ROOT', props: {}, children: [] };
  const stack: BlockNode[] = [root];
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);

  let inMultiLineValue: { node: BlockNode; key: string; parts: string[] } | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Stop before VBA CodeBehindForm section
    if (/^CodeBehindForm\b/i.test(trimmed)) break;

    if (inMultiLineValue) {
      if (trimmed === 'End') {
        inMultiLineValue.node.props[inMultiLineValue.key] = inMultiLineValue.parts.join('');
        inMultiLineValue = null;
      } else {
        inMultiLineValue.parts.push(unquoteAccessString(trimmed));
      }
      continue;
    }

    // Multi-line string property: Key = Begin ... End
    const multiMatch = trimmed.match(/^([A-Za-z0-9_]+)\s*=\s*Begin\s*$/);
    if (multiMatch) {
      inMultiLineValue = {
        node: stack[stack.length - 1],
        key: multiMatch[1],
        parts: [],
      };
      continue;
    }

    // Nested block: Begin TextBox / Begin Form / Begin
    const beginMatch = trimmed.match(/^Begin(?:\s+([A-Za-z0-9_]+))?\s*$/);
    if (beginMatch) {
      const child: BlockNode = {
        kind: beginMatch[1] || 'Block',
        props: {},
        children: [],
      };
      stack[stack.length - 1].children.push(child);
      stack.push(child);
      continue;
    }

    if (trimmed === 'End') {
      if (stack.length > 1) stack.pop();
      continue;
    }

    // Standard property: Key = Value
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = unquoteAccessString(trimmed.slice(eqIdx + 1));
      stack[stack.length - 1].props[key] = val;
    }
  }

  return root;
}

function findFirstBlock(node: BlockNode, kindLower: string): BlockNode | null {
  if (node.kind.toLowerCase() === kindLower) return node;
  for (const child of node.children) {
    const found = findFirstBlock(child, kindLower);
    if (found) return found;
  }
  return null;
}

function collectControls(
  node: BlockNode,
  out: AccessFormControl[],
  parentPageName?: string
): void {
  for (const child of node.children) {
    const kindLower = child.kind.toLowerCase();
    const controlType = BLOCK_TYPE_TO_CONTROL_TYPE[kindLower];

    if (kindLower === 'page') {
      const pageLabel = child.props.Caption || child.props.Name || 'Tab';
      collectControls(child, out, pageLabel);
      continue;
    }

    if (controlType !== undefined) {
      const name = child.props.Name || `${child.kind}_${out.length + 1}`;

      // Check for nested attached Label inside this control (Access SaveAsText structure)
      let attachedLabel: string | undefined;
      for (const nested of child.children) {
        if (nested.kind.toLowerCase() === 'block') {
          for (const inner of nested.children) {
            if (inner.kind.toLowerCase() === 'label' && inner.props.Caption) {
              attachedLabel = inner.props.Caption;
              break;
            }
          }
        } else if (nested.kind.toLowerCase() === 'label' && nested.props.Caption) {
          attachedLabel = nested.props.Caption;
          break;
        }
      }

      const events: Record<string, string> = {};
      for (const [k, v] of Object.entries(child.props)) {
        if (CONTROL_EVENT_KEYS.has(k) && v.trim()) {
          events[k] = v.trim();
        }
      }

      const pageCaptions: string[] = [];
      if (controlType === 123) {
        const gatherPages = (n: BlockNode) => {
          for (const ch of n.children) {
            if (ch.kind.toLowerCase() === 'page') {
              pageCaptions.push(ch.props.Caption || ch.props.Name || `Seite ${pageCaptions.length + 1}`);
            } else {
              gatherPages(ch);
            }
          }
        };
        gatherPages(child);
      }

      const ctrl: AccessFormControl = {
        name,
        controlType,
        x: twipsToPx(child.props.Left, 0),
        y: twipsToPx(child.props.Top, 0),
        width: twipsToPx(child.props.Width, 24),
        height: twipsToPx(child.props.Height, 18),
        caption: child.props.Caption || undefined,
        attachedLabel,
        controlSource: child.props.ControlSource || undefined,
        rowSource: child.props.RowSource || undefined,
        rowSourceType: child.props.RowSourceType || undefined,
        boundColumn: child.props.BoundColumn ? Number(child.props.BoundColumn) : undefined,
        columnCount: child.props.ColumnCount ? Number(child.props.ColumnCount) : undefined,
        sourceObject: child.props.SourceObject || undefined,
        linkMasterFields: child.props.LinkMasterFields || undefined,
        linkChildFields: child.props.LinkChildFields || undefined,
        parentName: parentPageName,
        ...(pageCaptions.length > 0 ? { pageCaptions } : {}),
        ...(Object.keys(events).length > 0 ? { events } : {}),
      };

      out.push(ctrl);

      // Recurse into Tab / OptionGroup children (skip attached labels of standard inputs)
      if (controlType === 123 || controlType === 107) {
        collectControls(child, out, parentPageName);
      }
      continue;
    }

    // Container blocks like Section, FormHeader, FormFooter, Block
    collectControls(child, out, parentPageName);
  }
}

/**
 * Parses a Microsoft Access `SaveAsText acForm` plain-text export into AccessFormMetadata.
 * Works identically on Windows, macOS, and Linux without Microsoft Access installed.
 */
export function parseAccessSaveAsTextForm(
  content: string,
  fileName?: string
): AccessFormMetadata | null {
  if (!content || !/\bBegin\s+Form\b/i.test(content)) {
    return null;
  }

  const tree = parseBlockTree(content);
  const formBlock = findFirstBlock(tree, 'form');
  if (!formBlock) return null;

  const baseName = fileName
    ? fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
    : 'AccessForm';
  const name = formBlock.props.Name || baseName;
  const caption = formBlock.props.Caption || name;
  const sourceTable = formBlock.props.RecordSource?.trim() || undefined;

  const events: Record<string, string> = {};
  for (const [k, v] of Object.entries(formBlock.props)) {
    if (FORM_EVENT_KEYS.has(k) && v.trim()) {
      events[k] = v.trim();
    }
  }

  const controls: AccessFormControl[] = [];
  collectControls(formBlock, controls);

  const sanitized = name.replace(/[^a-zA-Z0-9]/g, '_');
  const formId = sanitized.toLowerCase().startsWith('frm_') ? sanitized : `frm_${sanitized}`;

  return {
    id: formId,
    name,
    caption,
    sourceTable,
    importSource: 'save_as_text',
    widthPx: twipsToPx(formBlock.props.Width, 480),
    controls,
    ...(Object.keys(events).length > 0 ? { events } : {}),
  };
}
