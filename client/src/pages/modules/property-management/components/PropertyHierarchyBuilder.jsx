import React, { useState } from "react";
import { Building2, DoorOpen, Layers, Plus, Trash2 } from "lucide-react";

/**
 * Interactive hierarchy builder supporting:
 * 1. Multi-building complexes: Property -> Building -> Floor -> Unit
 * 2. Single-building / non-complex properties (Buildings optional): Property -> Floor -> Unit, or Property -> Unit
 *
 * State shape:
 * {
 *   buildings: [{ id, building_name, floors: [{ id, zone_name, floor_number, units: [{ id, space_name }] }], units: [{ id, space_name }] }],
 *   floors: [{ id, zone_name, floor_number, units: [{ id, space_name }] }],
 *   units: [{ id, space_name }]
 * }
 */
export default function PropertyHierarchyBuilder({
  propertyName = "",
  hierarchy = { buildings: [], floors: [], units: [] },
  onChange,
}) {
  const safe = {
    buildings: Array.isArray(hierarchy?.buildings) ? hierarchy.buildings : [],
    floors: Array.isArray(hierarchy?.floors) ? hierarchy.floors : [],
    units: Array.isArray(hierarchy?.units) ? hierarchy.units : [],
  };

  const [newBuildingName, setNewBuildingName] = useState("");
  const [newDirectFloorName, setNewDirectFloorName] = useState("");
  const [newDirectUnitName, setNewDirectUnitName] = useState("");
  const [floorInputs, setFloorInputs] = useState({});
  const [bldUnitInputs, setBldUnitInputs] = useState({});
  const [unitInputs, setUnitInputs] = useState({});

  const addBuilding = () => {
    const name = newBuildingName.trim();
    if (!name) return;
    onChange({
      ...safe,
      buildings: [
        ...safe.buildings,
        { id: `b-${Date.now()}`, building_name: name, floors: [], units: [] },
      ],
    });
    setNewBuildingName("");
  };

  const removeBuilding = (bIdx) => {
    onChange({
      ...safe,
      buildings: safe.buildings.filter((_, i) => i !== bIdx),
    });
  };

  const addDirectFloor = () => {
    const name = newDirectFloorName.trim();
    if (!name) return;
    onChange({
      ...safe,
      floors: [
        ...safe.floors,
        {
          id: `df-${Date.now()}`,
          zone_name: name,
          floor_number: safe.floors.length + 1,
          units: [],
        },
      ],
    });
    setNewDirectFloorName("");
  };

  const removeDirectFloor = (fIdx) => {
    onChange({
      ...safe,
      floors: safe.floors.filter((_, i) => i !== fIdx),
    });
  };

  const addUnitToDirectFloor = (fIdx) => {
    const key = `df-${fIdx}`;
    const name = String(unitInputs[key] || "").trim();
    if (!name) return;
    onChange({
      ...safe,
      floors: safe.floors.map((f, i) =>
        i === fIdx
          ? {
              ...f,
              units: [...(f.units || []), { id: `dfu-${Date.now()}`, space_name: name }],
            }
          : f
      ),
    });
    setUnitInputs((p) => ({ ...p, [key]: "" }));
  };

  const removeUnitFromDirectFloor = (fIdx, uIdx) => {
    onChange({
      ...safe,
      floors: safe.floors.map((f, i) =>
        i === fIdx
          ? { ...f, units: (f.units || []).filter((_, j) => j !== uIdx) }
          : f
      ),
    });
  };

  const addDirectUnit = () => {
    const name = newDirectUnitName.trim();
    if (!name) return;
    onChange({
      ...safe,
      units: [...safe.units, { id: `du-${Date.now()}`, space_name: name }],
    });
    setNewDirectUnitName("");
  };

  const removeDirectUnit = (uIdx) => {
    onChange({
      ...safe,
      units: safe.units.filter((_, i) => i !== uIdx),
    });
  };

  const addFloorToBuilding = (bIdx) => {
    const name = String(floorInputs[bIdx] || "").trim();
    if (!name) return;
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) =>
        i === bIdx
          ? {
              ...b,
              floors: [
                ...(b.floors || []),
                {
                  id: `f-${Date.now()}`,
                  zone_name: name,
                  floor_number: (b.floors || []).length + 1,
                  units: [],
                },
              ],
            }
          : b
      ),
    });
    setFloorInputs((p) => ({ ...p, [bIdx]: "" }));
  };

  const removeFloorFromBuilding = (bIdx, fIdx) => {
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) =>
        i === bIdx
          ? { ...b, floors: (b.floors || []).filter((_, j) => j !== fIdx) }
          : b
      ),
    });
  };

  const addUnitToBuilding = (bIdx) => {
    const name = String(bldUnitInputs[bIdx] || "").trim();
    if (!name) return;
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) =>
        i === bIdx
          ? {
              ...b,
              units: [...(b.units || []), { id: `bu-${Date.now()}`, space_name: name }],
            }
          : b
      ),
    });
    setBldUnitInputs((p) => ({ ...p, [bIdx]: "" }));
  };

  const removeUnitFromBuilding = (bIdx, uIdx) => {
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) =>
        i === bIdx
          ? { ...b, units: (b.units || []).filter((_, j) => j !== uIdx) }
          : b
      ),
    });
  };

  const addUnitToFloor = (bIdx, fIdx) => {
    const key = `${bIdx}-${fIdx}`;
    const name = String(unitInputs[key] || "").trim();
    if (!name) return;
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) => {
        if (i !== bIdx) return b;
        return {
          ...b,
          floors: (b.floors || []).map((f, j) =>
            j === fIdx
              ? {
                  ...f,
                  units: [...(f.units || []), { id: `u-${Date.now()}`, space_name: name }],
                }
              : f
          ),
        };
      }),
    });
    setUnitInputs((p) => ({ ...p, [key]: "" }));
  };

  const removeUnitFromFloor = (bIdx, fIdx, uIdx) => {
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) => {
        if (i !== bIdx) return b;
        return {
          ...b,
          floors: (b.floors || []).map((f, j) =>
            j === fIdx
              ? { ...f, units: (f.units || []).filter((_, k) => k !== uIdx) }
              : f
          ),
        };
      }),
    });
  };

  return (
    <div className="mt-3 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/10 space-y-3">
      {/* Property Header + Provisions for Building (optional), Direct Floor, Direct Unit */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
          <Building2 size={15} className="text-emerald-600" />
          <span>Property: {propertyName.trim() || "New Property"}</span>
          <span className="text-[11px] font-normal text-slate-500">
            (Add Buildings for a complex, or add Floors / Units directly)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className="input input-bordered input-xs flex-1"
              placeholder="Building (e.g. Building A)"
              value={newBuildingName}
              onChange={(e) => setNewBuildingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addBuilding();
                }
              }}
            />
            <button type="button" onClick={addBuilding} className="btn btn-xs btn-primary gap-1 shrink-0">
              <Plus size={11} /> Building
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className="input input-bordered input-xs flex-1"
              placeholder="Direct Floor (e.g. Floor 1)"
              value={newDirectFloorName}
              onChange={(e) => setNewDirectFloorName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addDirectFloor();
                }
              }}
            />
            <button type="button" onClick={addDirectFloor} className="btn btn-xs btn-outline gap-1 shrink-0">
              <Plus size={11} /> Floor
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className="input input-bordered input-xs flex-1"
              placeholder="Direct Unit (e.g. Unit 101)"
              value={newDirectUnitName}
              onChange={(e) => setNewDirectUnitName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addDirectUnit();
                }
              }}
            />
            <button type="button" onClick={addDirectUnit} className="btn btn-xs btn-outline gap-1 shrink-0">
              <Plus size={11} /> Unit
            </button>
          </div>
        </div>
      </div>

      {/* Tree View */}
      <div className="space-y-3 pl-4 border-l-2 border-emerald-400/50">
        {/* Direct Units under Property */}
        {safe.units.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {safe.units.map((u, uIdx) => (
              <span
                key={u.id || uIdx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                <DoorOpen size={12} className="text-emerald-600" />
                {u.space_name}
                <button type="button" onClick={() => removeDirectUnit(uIdx)} className="text-slate-400 hover:text-rose-500">
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Direct Floors under Property (when no separate Buildings) */}
        {safe.floors.map((flr, fIdx) => {
          const key = `df-${fIdx}`;
          return (
            <div
              key={flr.id || fIdx}
              className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Layers size={13} className="text-sky-600" />
                  <span>{flr.zone_name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    className="input input-bordered input-xs w-36"
                    placeholder="e.g. Unit A101"
                    value={unitInputs[key] || ""}
                    onChange={(e) => setUnitInputs((p) => ({ ...p, [key]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addUnitToDirectFloor(fIdx);
                      }
                    }}
                  />
                  <button type="button" onClick={() => addUnitToDirectFloor(fIdx)} className="btn btn-xs btn-primary gap-1">
                    <Plus size={11} /> Add Unit
                  </button>
                  <button type="button" onClick={() => removeDirectFloor(fIdx)} className="p-1 text-rose-500" title="Remove Floor">
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
              {(flr.units || []).length > 0 && (
                <div className="pl-4 border-l-2 border-dashed border-slate-300 dark:border-slate-600 flex flex-wrap gap-1.5 pt-1">
                  {flr.units.map((u, uIdx) => (
                    <span
                      key={u.id || uIdx}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                    >
                      <DoorOpen size={11} className="text-emerald-600" />
                      {u.space_name}
                      <button type="button" onClick={() => removeUnitFromDirectFloor(fIdx, uIdx)} className="text-slate-400 hover:text-rose-500">
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Buildings -> Floors -> Units */}
        {safe.buildings.map((bld, bIdx) => (
          <div
            key={bld.id || bIdx}
            className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                <Building2 size={13} className="text-emerald-600" />
                <span>{bld.building_name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  className="input input-bordered input-xs w-28"
                  placeholder="Floor (e.g. Floor 1)"
                  value={floorInputs[bIdx] || ""}
                  onChange={(e) => setFloorInputs((p) => ({ ...p, [bIdx]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addFloorToBuilding(bIdx);
                    }
                  }}
                />
                <button type="button" onClick={() => addFloorToBuilding(bIdx)} className="btn btn-xs btn-outline gap-1">
                  <Plus size={11} /> Floor
                </button>
                <input
                  type="text"
                  className="input input-bordered input-xs w-28"
                  placeholder="Unit (e.g. Unit A1)"
                  value={bldUnitInputs[bIdx] || ""}
                  onChange={(e) => setBldUnitInputs((p) => ({ ...p, [bIdx]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addUnitToBuilding(bIdx);
                    }
                  }}
                />
                <button type="button" onClick={() => addUnitToBuilding(bIdx)} className="btn btn-xs btn-outline gap-1">
                  <Plus size={11} /> Unit
                </button>
                <button type="button" onClick={() => removeBuilding(bIdx)} className="p-1 text-rose-500 hover:bg-rose-50 rounded" title="Remove Building">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>

            {(bld.units || []).length > 0 && (
              <div className="pl-4 border-l-2 border-dashed border-slate-300 dark:border-slate-600 flex flex-wrap gap-1.5">
                {bld.units.map((u, uIdx) => (
                  <span
                    key={u.id || uIdx}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                  >
                    <DoorOpen size={11} className="text-emerald-600" />
                    {u.space_name}
                    <button type="button" onClick={() => removeUnitFromBuilding(bIdx, uIdx)} className="text-slate-400 hover:text-rose-500">
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {(bld.floors || []).length > 0 && (
              <div className="pl-4 border-l-2 border-sky-300/60 space-y-2">
                {bld.floors.map((flr, fIdx) => {
                  const uKey = `${bIdx}-${fIdx}`;
                  return (
                    <div
                      key={flr.id || fIdx}
                      className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <Layers size={12} className="text-sky-600" />
                          <span>{flr.zone_name}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            className="input input-bordered input-xs w-32"
                            placeholder="e.g. Unit A101"
                            value={unitInputs[uKey] || ""}
                            onChange={(e) => setUnitInputs((p) => ({ ...p, [uKey]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addUnitToFloor(bIdx, fIdx);
                              }
                            }}
                          />
                          <button type="button" onClick={() => addUnitToFloor(bIdx, fIdx)} className="btn btn-xs btn-primary gap-1">
                            <Plus size={11} /> Add Unit
                          </button>
                          <button type="button" onClick={() => removeFloorFromBuilding(bIdx, fIdx)} className="p-1 text-rose-500" title="Remove Floor">
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>

                      {(flr.units || []).length > 0 && (
                        <div className="pl-4 border-l-2 border-dashed border-slate-300 dark:border-slate-600 flex flex-wrap gap-1.5 pt-1">
                          {flr.units.map((u, uIdx) => (
                            <span
                              key={u.id || uIdx}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                            >
                              <DoorOpen size={11} className="text-emerald-600" />
                              {u.space_name}
                              <button type="button" onClick={() => removeUnitFromFloor(bIdx, fIdx, uIdx)} className="text-slate-400 hover:text-rose-500">
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
