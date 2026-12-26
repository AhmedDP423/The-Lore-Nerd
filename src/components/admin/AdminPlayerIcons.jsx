import React, { useRef, useState } from "react";
import { isRegionIcon } from "../../data/defaultData.js";
import { useGame } from "../../context/GameContext.jsx";
import { resolveImageSrc, deleteStoredImage } from "../../storage/imageCache.js";
import ImageUploadButton from "../ImageUploadButton.jsx";

/** اسم الملف بدون الامتداد وبحروف صغيرة — لفحص التكرار. */
const normName = (name) =>
  String(name || "")
    .replace(/\.[^.]+$/, "")
    .trim()
    .toLowerCase();

const NO_GROUP = "__none";

/**
 * صفحة "تعديل ايقونات اللاعبين":
 *  - أيقونات مقسّمة لمجموعات بأسماء، وكل مجموعة تتفتح وتتقفل.
 *  - إضافة أكتر من أيقونة مرة واحدة (في أي مجموعة)، مع منع تكرار اسم الملف.
 *  - سحب وإفلات لترتيب الأيقونات أو نقلها بين المجموعات.
 *  - زر "تحديد": تحديد أكتر من أيقونة ونقلها لمجموعة أو حذفها.
 */
export default function AdminPlayerIcons() {
  const { state, actions } = useGame();
  const icons = (state.playerIcons || []).filter((i) => !isRegionIcon(i));
  const groups = state.playerIconGroups || [];

  const [collapsed, setCollapsed] = useState({});
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null); // أيقونة أو رأس مجموعة تحت السحب
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [moveOpen, setMoveOpen] = useState(false);
  const batchNames = useRef(new Set());

  const sections = [
    ...groups.map((g) => ({ id: g.id, name: g.name, group: g })),
    { id: NO_GROUP, name: "بدون مجموعة", group: null },
  ].map((sec) => ({
    ...sec,
    icons: icons.filter((i) => (sec.group ? i.groupId === sec.id : !i.groupId)),
  }));

  const toggleCollapse = (id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }));

  /* ---------- رفع الأيقونات ---------- */
  const validate = (file) => {
    const key = normName(file.name);
    const exists = icons.some((i) => normName(i.name) === key) || batchNames.current.has(key);
    if (exists) return "أيقونة بنفس اسم الملف موجودة بالفعل";
    batchNames.current.add(key);
    return null;
  };

  const handleBatchDone = (rejected) => {
    batchNames.current = new Set();
    if (rejected.length > 0) {
      alert(
        "اترفضت الأيقونات دي لأن ليها نفس اسم أيقونة موجودة:\n\n" +
          rejected.map((r) => `• ${r.name}`).join("\n")
      );
    }
  };

  const uploadProps = (groupId) => ({
    category: "icons",
    multiple: true,
    validate,
    onBatchDone: handleBatchDone,
    onUpload: (ref, file) =>
      actions.addPlayerIcon(ref, file?.name ? file.name.replace(/\.[^.]+$/, "") : "", groupId),
  });

  /* ---------- المجموعات ---------- */
  const handleAddGroup = () => {
    const name = prompt("اسم المجموعة الجديدة:");
    if (name && name.trim()) actions.addIconGroup(name.trim());
  };
  const handleRenameGroup = (g) => {
    const name = prompt("اسم المجموعة:", g.name);
    if (name && name.trim()) actions.renameIconGroup(g.id, name.trim());
  };
  const handleDeleteGroup = (g, count) => {
    const msg = count
      ? `حذف مجموعة "${g.name}"؟ الـ${count} أيقونة اللي فيها هتتنقل لـ«بدون مجموعة» (مش هتتحذف).`
      : `حذف مجموعة "${g.name}"؟`;
    if (confirm(msg)) actions.deleteIconGroup(g.id);
  };

  /* ---------- حذف / تحديد ---------- */
  const deleteIcons = async (list) => {
    for (const ic of list) await deleteStoredImage(ic.image);
    actions.deletePlayerIcons(list.map((i) => i.id));
  };

  const handleDeleteOne = async (icon) => {
    if (!confirm("حذف الأيقونة دي؟ أي لاعب مختارها في جلسة شغّالة هتختفي منه.")) return;
    await deleteIcons([icon]);
  };

  const toggleSelected = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const exitSelectMode = () => {
    setMoveOpen(false);
    setSelectMode(false);
    setSelected(new Set());
  };

  const selectAllIn = (list) =>
    setSelected((prev) => {
      const next = new Set(prev);
      const allSelected = list.every((i) => next.has(i.id));
      list.forEach((i) => (allSelected ? next.delete(i.id) : next.add(i.id)));
      return next;
    });

  // المجموعة بتتختار بعد تحديد الأيقونات (مفيش مجموعة مختارة مسبقًا)
  const handleMoveSelected = (groupId) => {
    if (selected.size === 0) return;
    actions.movePlayerIcons([...selected], groupId);
    setSelected(new Set());
    setMoveOpen(false);
  };

  const handleDeleteSelected = async () => {
    if (selected.size === 0) return;
    if (!confirm(`حذف ${selected.size} أيقونة نهائيًا؟`)) return;
    await deleteIcons(icons.filter((i) => selected.has(i.id)));
    setSelected(new Set());
  };

  /* ---------- سحب وإفلات ---------- */
  const endDrag = () => {
    setDragId(null);
    setOverId(null);
  };
  const dropOnIcon = (target) => {
    if (dragId && dragId !== target.id) actions.placePlayerIcon(dragId, target.groupId || null, target.id);
    endDrag();
  };
  const dropOnSection = (sec) => {
    if (dragId) actions.placePlayerIcon(dragId, sec.group ? sec.id : null, null);
    endDrag();
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <div className="stack" style={{ gap: 4, maxWidth: 560 }}>
          <h2 className="title-md">أيقونات اللاعبين</h2>
          <span className="field-hint">
            رتّب الأيقونات في مجموعات (تفتح وتتقفل). اسحب أي أيقونة وسيبها في مكانها أو في مجموعة
            تانية، أو استخدم «تحديد» لنقل/حذف أكتر من أيقونة مرة واحدة. ممنوع تكرار نفس اسم الملف.
          </span>
        </div>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <ImageUploadButton
            label="＋ إضافة أيقونات"
            className="btn btn-primary"
            {...uploadProps(null)}
          />
          <button className="btn btn-secondary" onClick={handleAddGroup}>
            ＋ مجموعة جديدة
          </button>
          <button
            className={`btn btn-secondary ${selectMode ? "icons-select-active" : ""}`}
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
          >
            {selectMode ? "✕ إنهاء التحديد" : "☑ تحديد"}
          </button>
        </div>
      </div>

      {selectMode && (
        <div className="icons-select-bar fade-in">
          <span className="icons-select-count">
            {selected.size === 0 ? "اختار الأيقونات اللي عايزها" : `تم تحديد ${selected.size}`}
          </span>
          {selected.size > 0 && (
            <>
              <div className="icons-move-wrap">
                <button className="btn btn-secondary" onClick={() => setMoveOpen((o) => !o)}>
                  نقل إلى مجموعة… ▾
                </button>
                {moveOpen && (
                  <div className="icons-move-menu fade-in">
                    {groups.map((g) => (
                      <button key={g.id} onClick={() => handleMoveSelected(g.id)}>
                        {g.name}
                      </button>
                    ))}
                    <button onClick={() => handleMoveSelected(null)}>بدون مجموعة</button>
                  </div>
                )}
              </div>
              <button className="btn btn-danger" onClick={handleDeleteSelected}>
                🗑 حذف المحدد
              </button>
            </>
          )}
        </div>
      )}

      {sections.map((sec) => {
        // «بدون مجموعة» تظهر لو فيها أيقونات، أو لو مفيش مجموعات خالص
        if (!sec.group && sec.icons.length === 0 && groups.length > 0) return null;
        const isCollapsed = collapsed[sec.id];
        return (
          <div
            key={sec.id}
            className={`icon-group ${overId === `sec:${sec.id}` ? "drop-target" : ""}`}
          >
            <div
              className="icon-group-header"
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOverId(`sec:${sec.id}`);
              }}
              onDrop={(e) => {
                e.preventDefault();
                dropOnSection(sec);
              }}
            >
              <button
                className="icon-group-toggle"
                onClick={() => toggleCollapse(sec.id)}
                aria-expanded={!isCollapsed}
              >
                <span className={`chev ${isCollapsed ? "closed" : ""}`}>▾</span>
                <span className="icon-group-name">{sec.name}</span>
                <span className="icon-group-count">{sec.icons.length}</span>
              </button>
              <div className="icon-group-actions">
                {selectMode && sec.icons.length > 0 && (
                  <button className="btn btn-ghost btn-small" onClick={() => selectAllIn(sec.icons)}>
                    تحديد الكل
                  </button>
                )}
                <ImageUploadButton
                  label="＋ أيقونات"
                  className="btn btn-ghost btn-small"
                  {...uploadProps(sec.group ? sec.id : null)}
                />
                {sec.group && (
                  <>
                    <button className="btn btn-ghost btn-small" onClick={() => handleRenameGroup(sec.group)}>
                      ✎ تسمية
                    </button>
                    <button
                      className="btn btn-ghost btn-small"
                      onClick={() => handleDeleteGroup(sec.group, sec.icons.length)}
                    >
                      🗑
                    </button>
                  </>
                )}
              </div>
            </div>

            {!isCollapsed && (
              <div
                className="admin-icons-grid"
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  setOverId(`sec:${sec.id}`);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  dropOnSection(sec);
                }}
              >
                {sec.icons.length === 0 && <p className="field-hint">مجموعة فاضية — اسحب أيقونات هنا أو أضف جديدة.</p>}
                {sec.icons.map((icon) => {
                  const isSel = selected.has(icon.id);
                  return (
                    <div
                      key={icon.id}
                      className={`admin-icon-card ${dragId === icon.id ? "dragging" : ""} ${
                        overId === icon.id && dragId !== icon.id ? "drop-target" : ""
                      } ${isSel ? "selected" : ""} ${selectMode ? "selectable" : ""}`}
                      draggable={!selectMode}
                      onClick={() => selectMode && toggleSelected(icon.id)}
                      onDragStart={(e) => {
                        setDragId(icon.id);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", icon.id);
                      }}
                      onDragOver={(e) => {
                        if (!dragId) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (overId !== icon.id) setOverId(icon.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        dropOnIcon(icon);
                      }}
                      onDragEnd={endDrag}
                      title={icon.name || ""}
                    >
                      <img src={resolveImageSrc(icon.image)} alt="" draggable={false} />
                      <span className="admin-icon-name">{icon.name}</span>
                      {selectMode ? (
                        <span className="admin-icon-check">{isSel ? "✓" : ""}</span>
                      ) : (
                        <button
                          className="admin-icon-delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteOne(icon);
                          }}
                          aria-label="حذف الأيقونة"
                          title="حذف"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
