import React, { useState } from "react";
import { Building2, DoorOpen, Layers, ListTree, Plus, Trash2 } from "lucide-react";

/**
 * Interactive hierarchy builder supporting:
 * 1. Multi-building complexes: Property -> Building -> Floor -> Unit
 * 2. Single-building / non-complex properties (Buildings optional): Property -> Floor -> Unit, or Property -> Unit
 * 3. Standalone properties (buildings hidden): Floor -> Unit -> Space cascade
 *
 * State shape:
 * {
 *   buildings: [{ id, building_name, floors: [{ id, zone_name, floor_number, units: [{ id, space_name, spaces: [] }] }], units: [{ id, space_name, spaces: [] }] }],
 *   floors: [{ id, zone_name, floor_number, units: [{ id, space_name, spaces: [{ id, space_name }] }] }],
 *   units: [{ id, space_name, spaces: [{ id, space_name }] }]
 * }
 */
export default function PropertyHierarchyBuilder({
  propertyName = "",
  hierarchy = { buildings: [], floors: [], units: [] },
  onChange,
  standalone = false,
}) {
  const safe = {
    buildings: Array.isArray(hierarchy?.buildings) ? hierarchy.buildings : [],
    floors: Array.isArray(hierarchy?.floors) ? hierarchy.floors : [],
    units: Array.isArray(hierarchy?.units) ? hierarchy.units : [],
  };

  const [newBuildingName, setNewBuildingName] = useState("");
  const [newDirectFloorName, setNewDirectFloorName] = useState("");
  const [floorInputs, setFloorInputs] = useState({});
  const [unitInputs, setUnitInputs] = useState({});
  const [spaceInputs, setSpaceInputs] = useState({});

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
              units: [
                ...(f.units || []),
                { id: `dfu-${Date.now()}`, space_name: name, spaces: [] },
              ],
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

  const addSpaceToDirectFloorUnit = (fIdx, uIdx, inputKey) => {
    const name = String(spaceInputs[inputKey] || "").trim();
    if (!name) return;
    onChange({
      ...safe,
      floors: safe.floors.map((f, i) =>
        i === fIdx
          ? {
              ...f,
              units: (f.units || []).map((u, j) =>
                j === uIdx
                  ? {
                      ...u,
                      spaces: [
                        ...(u.spaces || []),
                        { id: `dfs-${Date.now()}`, space_name: name },
                      ],
                    }
                  : u
              ),
            }
          : f
      ),
    });
    setSpaceInputs((p) => ({ ...p, [inputKey]: "" }));
  };

  const removeSpaceFromDirectFloorUnit = (fIdx, uIdx, sIdx) => {
    onChange({
      ...safe,
      floors: safe.floors.map((f, i) =>
        i === fIdx
          ? {
              ...f,
              units: (f.units || []).map((u, j) =>
                j === uIdx
                  ? { ...u, spaces: (u.spaces || []).filter((_, k) => k !== sIdx) }
                  : u
              ),
            }
          : f
      ),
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
                  units: [
                    ...(f.units || []),
                    { id: `u-${Date.now()}`, space_name: name, spaces: [] },
                  ],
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

  const addSpaceToBuildingFloorUnit = (bIdx, fIdx, uIdx, inputKey) => {
    const name = String(spaceInputs[inputKey] || "").trim();
    if (!name) return;
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) =>
        i !== bIdx
          ? b
          : {
              ...b,
              floors: (b.floors || []).map((f, j) =>
                j !== fIdx
                  ? f
                  : {
                      ...f,
                      units: (f.units || []).map((u, k) =>
                        k === uIdx
                          ? {
                              ...u,
                              spaces: [
                                ...(u.spaces || []),
                                { id: `bfs-${Date.now()}`, space_name: name },
                              ],
                            }
                          : u
                      ),
                    }
              ),
            }
      ),
    });
    setSpaceInputs((p) => ({ ...p, [inputKey]: "" }));
  };

  const removeSpaceFromBuildingFloorUnit = (bIdx, fIdx, uIdx, sIdx) => {
    onChange({
      ...safe,
      buildings: safe.buildings.map((b, i) =>
        i !== bIdx
          ? b
          : {
              ...b,
              floors: (b.floors || []).map((f, j) =>
                j !== fIdx
                  ? f
                  : {
                      ...f,
                      units: (f.units || []).map((u, k) =>
                        k === uIdx
                          ? {
                              ...u,
                              spaces: (u.spaces || []).filter(
                                (_, spaceIndex) => spaceIndex !== sIdx
                              ),
                            }
                          : u
                      ),
                    }
              ),
            }
      ),
    });
  };

  return (
    <div className="mt-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_2px_4px_-1px_rgba(71,85,105,0.16),0_1px_2px_-1px_rgba(71,85,105,0.10)] space-y-3">
      {/* Property Header and the next available hierarchy level */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
          <Building2 size={15} className="text-emerald-600" />
          <span>Property: {propertyName.trim() || "New Property"}</span>
          <span className="text-[11px] font-normal text-slate-500">
            {standalone
              ? "(Standalone: add a Floor, then Units under the floor, then Spaces under each unit)"
              : "(Add a Building, then Floors, Units, and Spaces under it)"}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {!standalone && (
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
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
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={addBuilding}
                  className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                >
                  <Plus size={10} /> Building
                </button>
                <span className="w-6 h-6 shrink-0" aria-hidden="true" />
              </div>
            </div>
          )}

          {standalone && (
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
                placeholder="First Floor"
                value={newDirectFloorName}
                onChange={(e) => setNewDirectFloorName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addDirectFloor();
                  }
                }}
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={addDirectFloor}
                  className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                >
                  <Plus size={10} /> Floor
                </button>
                <span className="w-6 h-6 shrink-0" aria-hidden="true" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hierarchy tree — clean top-down indented layout without background fill, color accents, or side borders */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <ListTree size={12} className="text-slate-500 dark:text-slate-400" />
          <span>Hierarchy</span>
          <span className="font-normal normal-case tracking-normal text-slate-400 dark:text-slate-500">
            {standalone
              ? "Property → Floor → Unit → Space"
              : "Property → Building → Floor → Unit → Space"}
          </span>
        </div>

        {standalone && safe.floors.length === 0 && (
          <p className="py-2 text-[11px] italic text-slate-400 dark:text-slate-500">
            No floors yet — add a floor above, then add units to it and spaces to each unit.
          </p>
        )}

        {!standalone && safe.buildings.length === 0 && (
          <p className="py-2 text-[11px] italic text-slate-400 dark:text-slate-500">
            No buildings yet — add a building above, then add floors, units and spaces under it.
          </p>
        )}

        {/* Standalone floors */}
        {standalone && (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {safe.floors.map((flr, fIdx) => {
              const key = `df-${fIdx}`;
              return (
                <div
                  key={flr.id || fIdx}
                  className="py-3 first:pt-0 last:pb-0 space-y-3"
                >
                  {/* Floor header */}
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2 min-w-0">
                      <Layers size={14} className="shrink-0 text-slate-500 dark:text-slate-400" />
                      <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {flr.zone_name}
                      </span>
                      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Floor
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => addUnitToDirectFloor(fIdx)}
                        className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                      >
                        <Plus size={10} /> Add Unit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDirectFloor(fIdx)}
                        className="w-6 h-6 flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="Remove Floor"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Floor children: indented vertically with no side border or background */}
                  <div className="pl-6 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-12 shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Units
                      </span>
                      <input
                        type="text"
                        className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
                        placeholder="Apartment 101"
                        value={unitInputs[key] || ""}
                        onChange={(e) => setUnitInputs((p) => ({ ...p, [key]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addUnitToDirectFloor(fIdx);
                          }
                        }}
                      />
                    </div>

                    {(flr.units || []).length === 0 ? (
                      <p className="pl-14 text-[11px] italic text-slate-400 dark:text-slate-500">
                        No units yet — add a unit to {flr.zone_name}.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {flr.units.map((u, uIdx) => {
                          const spaceKey = `sp-${flr.id || fIdx}-${u.id || uIdx}`;
                          return (
                            <div
                              key={u.id || uIdx}
                              className="py-2.5 first:pt-0 last:pb-0 space-y-2"
                            >
                              {/* Unit header */}
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <DoorOpen size={13} className="shrink-0 text-slate-500 dark:text-slate-400" />
                                  <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                    {u.space_name}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                    Unit
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => addSpaceToDirectFloorUnit(fIdx, uIdx, spaceKey)}
                                    className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                                  >
                                    <Plus size={10} /> Add Space
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeUnitFromDirectFloor(fIdx, uIdx)}
                                    className="w-6 h-6 flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                    title="Remove Unit"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>

                              {/* Unit children: indented spaces */}
                              <div className="pl-6 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="w-12 shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                    Spaces
                                  </span>
                                  <input
                                    type="text"
                                    className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
                                    placeholder="Master Bedroom"
                                    value={spaceInputs[spaceKey] || ""}
                                    onChange={(e) =>
                                      setSpaceInputs((p) => ({ ...p, [spaceKey]: e.target.value }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        addSpaceToDirectFloorUnit(fIdx, uIdx, spaceKey);
                                      }
                                    }}
                                  />
                                </div>

                                {(u.spaces || []).length === 0 ? (
                                  <p className="pl-14 text-[11px] italic text-slate-400 dark:text-slate-500">
                                    No spaces yet — add a space inside {u.space_name}.
                                  </p>
                                ) : (
                                  <div className="pl-14 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                    {(u.spaces || []).map((sp, sIdx) => (
                                      <span
                                        key={sp.id || sIdx}
                                        className="inline-flex items-center gap-1.5 pb-0.5 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                                      >
                                        <DoorOpen size={11} className="shrink-0 text-slate-400 dark:text-slate-500" />
                                        {sp.space_name}
                                        <button
                                          type="button"
                                          onClick={() => removeSpaceFromDirectFloorUnit(fIdx, uIdx, sIdx)}
                                          className="ml-0.5 leading-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                          title="Remove Space"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Buildings -> Floors -> Units */}
        {!standalone && safe.buildings.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {safe.buildings.map((bld, bIdx) => (
              <div key={bld.id || bIdx} className="py-3 first:pt-0 last:pb-0 space-y-3">
                {/* Building header */}
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 size={14} className="shrink-0 text-slate-500 dark:text-slate-400" />
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {bld.building_name}
                    </span>
                    <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Building
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => addFloorToBuilding(bIdx)}
                      className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                    >
                      <Plus size={10} /> Add Floor
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBuilding(bIdx)}
                      className="w-6 h-6 flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="Remove Building"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Building children: indented vertically with no side border or background */}
                <div className="pl-6 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-12 shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Floors
                    </span>
                    <input
                      type="text"
                      className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
                      placeholder="First Floor"
                      value={floorInputs[bIdx] || ""}
                      onChange={(e) => setFloorInputs((p) => ({ ...p, [bIdx]: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addFloorToBuilding(bIdx);
                        }
                      }}
                    />
                  </div>

                  {(bld.floors || []).length === 0 ? (
                    <p className="pl-14 text-[11px] italic text-slate-400 dark:text-slate-500">
                      No floors yet — add a floor to {bld.building_name}.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {bld.floors.map((flr, fIdx) => {
                        const uKey = `${bIdx}-${fIdx}`;
                        return (
                          <div key={flr.id || fIdx} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                            {/* Floor header */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Layers size={13} className="shrink-0 text-slate-500 dark:text-slate-400" />
                                <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  {flr.zone_name}
                                </span>
                                <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                  Floor
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => addUnitToFloor(bIdx, fIdx)}
                                  className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                                >
                                  <Plus size={10} /> Add Unit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeFloorFromBuilding(bIdx, fIdx)}
                                  className="w-6 h-6 flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                  title="Remove Floor"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>

                            {/* Floor children: indented units */}
                            <div className="pl-6 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="w-12 shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                  Units
                                </span>
                                <input
                                  type="text"
                                  className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
                                  placeholder="Apartment 101"
                                  value={unitInputs[uKey] || ""}
                                  onChange={(e) => setUnitInputs((p) => ({ ...p, [uKey]: e.target.value }))}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      addUnitToFloor(bIdx, fIdx);
                                    }
                                  }}
                                />
                              </div>

                              {(flr.units || []).length === 0 ? (
                                <p className="pl-14 text-[11px] italic text-slate-400 dark:text-slate-500">
                                  No units yet — add a unit to {flr.zone_name}.
                                </p>
                              ) : (
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {flr.units.map((u, uIdx) => {
                                    const spaceKey = `bfs-${flr.id || fIdx}-${u.id || uIdx}`;
                                    return (
                                      <div key={u.id || uIdx} className="py-2.5 first:pt-0 last:pb-0 space-y-2">
                                        {/* Unit header */}
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <DoorOpen size={13} className="shrink-0 text-slate-500 dark:text-slate-400" />
                                            <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                              {u.space_name}
                                            </span>
                                            <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                              Unit
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                addSpaceToBuildingFloorUnit(bIdx, fIdx, uIdx, spaceKey)
                                              }
                                              className="btn btn-xs btn-primary !h-[34px] !min-h-[34px] !w-[108px] !px-2 !py-0 !rounded-lg !text-[10px] !justify-center gap-1 shrink-0"
                                            >
                                              <Plus size={10} /> Add Space
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => removeUnitFromFloor(bIdx, fIdx, uIdx)}
                                              className="w-6 h-6 flex items-center justify-center shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                              title="Remove Unit"
                                            >
                                              <Trash2 size={12} />
                                            </button>
                                          </div>
                                        </div>

                                        {/* Unit children: indented spaces */}
                                        <div className="pl-6 space-y-2">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="w-12 shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                              Spaces
                                            </span>
                                            <input
                                              type="text"
                                              className="input input-bordered input-xs w-48 sm:w-[212px] shrink-0"
                                              placeholder="Master Bedroom"
                                              value={spaceInputs[spaceKey] || ""}
                                              onChange={(e) =>
                                                setSpaceInputs((p) => ({
                                                  ...p,
                                                  [spaceKey]: e.target.value,
                                                }))
                                              }
                                              onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                  e.preventDefault();
                                                  addSpaceToBuildingFloorUnit(bIdx, fIdx, uIdx, spaceKey);
                                                }
                                              }}
                                            />
                                          </div>
                                          {(u.spaces || []).length === 0 ? (
                                            <p className="pl-14 text-[11px] italic text-slate-400 dark:text-slate-500">
                                              No spaces yet — add a space inside {u.space_name}.
                                            </p>
                                          ) : (
                                            <div className="pl-14 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                              {u.spaces.map((space, sIdx) => (
                                                <span
                                                  key={space.id || sIdx}
                                                  className="inline-flex items-center gap-1.5 pb-0.5 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                                                >
                                                  <DoorOpen size={11} className="shrink-0 text-slate-400 dark:text-slate-500" />
                                                  {space.space_name}
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      removeSpaceFromBuildingFloorUnit(bIdx, fIdx, uIdx, sIdx)
                                                    }
                                                    className="ml-0.5 leading-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                                    title="Remove Space"
                                                  >
                                                    ×
                                                  </button>
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
