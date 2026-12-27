import React from 'react';
import { DATA_TYPES } from '../../../config/dataTypes';
import { typeGroups, typeLabel } from '../../../config/sqlTypes';

export const TypeOptions = React.memo(function TypeOptions({db, current, strict = false, importOnly = false}: {
  db: string; current: string; strict?: boolean; importOnly?: boolean;
}) {
  const groups = typeGroups(db,strict);
  if (importOnly) {
    // Excel supplies values, not generated columns, binary objects or geometry.
    delete groups['Geodaten'];
    delete groups['Binärdaten'];
    groups['Spezialtypen'] = groups['Spezialtypen']?.filter(k => ['JSON','UUID','UNIQUEIDENTIFIER','XML'].includes(k)) ?? [];
  }
  return <>
    {!Object.values(groups).some(keys => keys.some(k => k === current)) &&
      <option value={current}>{current} · prüfen</option>}
    {Object.entries(groups).map(([group,keys]) => keys.length > 0 &&
      <optgroup key={group} label={group}>{keys.map(k => <option key={k} value={k}>
        {group === 'Fachtypen' ? DATA_TYPES[k].label : typeLabel(k)}
      </option>)}</optgroup>)}
  </>;
});
