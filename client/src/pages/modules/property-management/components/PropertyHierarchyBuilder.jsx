import React, { useState } from "react";
import { Building2, DoorOpen, Layers, Plus, Trash2 } from "lucide-react";

/**
 * Interactive hierarchy builder for Multi-Tier Properties:
 * Property -> Building -> Floor -> Unit
 */
export default function PropertyHierarchyBuilder({
  propertyName = "",
  nodes = [],
  onChange,
}) {
  const [newBuildingName, setNewBuildingName] = useState("");
  const [floorInputs, setFloorInputs] = useState({});
  const [unitInputs, setUnitInputs] = useState({});

  const addBuilding = () => {
    const name = newBuildingName.trim();
    if (!name) return;
    onChange([
      ...nodes,
      { id: `b-${Date.now()}`, building_name: name, floors: [] },
    ]);
    setNewBuildingName("");
  };

  const removeBuilding = (bIdx) => {
    onChange(nodes.filter((_, i) => i !== bIdx));
  };

  const addFloor = (bIdx) => {
    const name = String(floorInputs[bIdx] || "").trim();
    if (!name) return;
    const next = nodes.map((b, i) =>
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
    );
    onChange(next);
    setFloorInputs((prev) => ({ ...prev, [bIdx]: "" }));
  };

  const removeFloor = (bIdx, fIdx) => {
    onChange(
      nodes.map((b, i) =>
        i === bIdx
          ? { ...b, floors: (b.floors || []).filter((_, j) => j !== fIdx) }
          : b
      )
    );
  };

  const addUnit = (bIdx, fIdx) => {
    const key = `${bIdx}-${fIdx}`;
    const name = String(unitInputs[key] || "").trim();
    if (!name) return;
    const next = nodes.map((b, i) => {
      if (i !== bIdx) return b;
      return {
        ...b,
        floors: (b.floors || []).map((f, j) =>
          j === fIdx
            ? {
                ...f,
                units: [
                  ...(f.units || []),
                  { id: `u-${Date.now()}`, space_name: name },
                ],
              }
            : f
        ),
      };
    });
    onChange(next);
    setUnitInputs((prev) => ({ ...prev, [key]: "" }));
  };

  const removeUnit = (bIdx, fIdx, uIdx) => {
    onChange(
      nodes.map((b, i) => {
        if (i !== bIdx) return b;
        return {
          ...b,
          floors: (b.floors || []).map((f, j) =>
            j === fIdx
              ? { ...f, units: (f.units || []).filter((_, k) => k !== uIdx) }
              : f
          ),
        };
      })
    );
  };

  return (
    <div className="mt-3 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/10 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
          <Building2 size={15} className="text-emerald-600" />
          <span>Property: {propertyName.trim() || "New Property"}</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            className="input input-bordered input-xs w-44"
            placeholder="e.g. Building A"
            value={newBuildingName}
            onChange={(e) => setNewBuildingName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addBuilding();
              }
            }}
          />
          <button
            type="button"
            onClick={addBuilding}
            className="btn btn-xs btn-primary gap-1"
          >
            <Plus size={12} /> Add Building
          </button>
        </div>
      </div>

      {nodes.length === 0 ? (
        <div className="text-[11px] text-slate-500 italic pl-4 border-l-2 border-emerald-300 dark:border-emerald-800">
          Add buildings (e.g. Building A, Building B), then add floors (e.g. Floor 1, Floor 2) and units (e.g. Unit A101, Unit A102) to automatically link them on save.
        </div>
      ) : (
        <div className="space-y-3 pl-4 border-l-2 border-emerald-400/50">
          {nodes.map((bld, bIdx) => (
            <div
              key={bld.id || bIdx}
              className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                  <Building2 size={13} className="text-emerald-600" />
                  <span>{bld.building_name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    className="input input-bordered input-xs w-32"
                    placeholder="e.g. Floor 1"
                    value={floorInputs[bIdx] || ""}
                    onChange={(e) =>
                      setFloorInputs((p) => ({ ...p, [bIdx]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addFloor(bIdx);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => addFloor(bIdx)}
                    className="btn btn-xs btn-outline gap-1"
                  >
                    <Plus size={11} /> Floor
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBuilding(bIdx)}
                    className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                    title="Remove Building"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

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
                              onChange={(e) =>
                                setUnitInputs((p) => ({
                                  ...p,
                                  [uKey]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addUnit(bIdx, fIdx);
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => addUnit(bIdx, fIdx)}
                              className="btn btn-xs btn-outline gap-1"
                            >
                              <Plus size={11} /> Unit
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFloor(bIdx, fIdx)}
                              className="p-1 text-rose-500"
                              title="Remove Floor"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>

                        {(flr.units || []).length > 0 && (
                          <div className="pl-4 border-l-2 border-dashed border-slate-300 dark:border-slate-600 flex flex-wrap gap-1.5 pt-1">
                            {flr.units.map((u, uIdx) => (
                              <span
                                key={u.id || uIdx}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                              >
                                <DoorOpen size={11} className="text-emerald-600" />
                                {u.space_name}
                                <button
                                  type="button"
                                  onClick={() => removeUnit(bIdx, fIdx, uIdx)}
                                  className="text-slate-400 hover:text-rose-500"
                                >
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
      )}
    </div>
  );
}
