import React, { useState } from "react";
import { useGame } from "../../context/GameContext.jsx";
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  QUESTION_DIFFICULTIES,
  QUESTION_DIFFICULTY_LABELS,
} from "../../data/constants.js";
import AppSelect from "../AppSelect.jsx";
import ThumbImage from "../ThumbImage.jsx";
import { resolveImageSrc, deleteStoredImage } from "../../storage/imageCache.js";

const SORT_OPTIONS = [
  { value: "points", label: "ترتيب حسب: عدد النقاط" },
  { value: "difficulty", label: "ترتيب حسب: درجة الصعوبة" },
  { value: "type", label: "ترتيب حسب: نوع السؤال" },
];
const DIFFICULTY_ORDER = [QUESTION_DIFFICULTIES.EASY, QUESTION_DIFFICULTIES.MEDIUM, QUESTION_DIFFICULTIES.HARD];
const TYPE_ORDER = [QUESTION_TYPES.TEXT, QUESTION_TYPES.MCQ, QUESTION_TYPES.ORDERING];
const SORT_KEY = "lol-admin-question-sort";

const rank = (order, v) => {
  const i = order.indexOf(v);
  return i === -1 ? order.length : i;
};

/** مفتاح الترتيب الأساسي (نقاط السؤال بس، البونص مش محسوب) */
function sortValue(q, by) {
  if (by === "difficulty") return rank(DIFFICULTY_ORDER, q.difficulty || QUESTION_DIFFICULTIES.MEDIUM);
  if (by === "type") return rank(TYPE_ORDER, q.type);
  return q.points;
}

function loadSort() {
  try {
    const saved = JSON.parse(localStorage.getItem(SORT_KEY) || "null");
    if (saved && SORT_OPTIONS.some((o) => o.value === saved.by)) return saved;
  } catch {
    /* تجاهل */
  }
  return { by: "points", desc: false };
}

export default function AdminQuestionList({ region, go }) {
  const { actions } = useGame();
  const [sort, setSortState] = useState(loadSort);
  const setSort = (next) => {
    setSortState(next);
    try {
      localStorage.setItem(SORT_KEY, JSON.stringify(next));
    } catch {
      /* تجاهل */
    }
  };

  const sorted = [...region.questionBank].sort((a, b) => {
    const dir = sort.desc ? -1 : 1;
    const primary = (sortValue(a, sort.by) - sortValue(b, sort.by)) * dir;
    if (primary !== 0) return primary;
    // تعادل: النقاط تصاعديًا (وبعدها الصعوبة) عشان الترتيب يفضل ثابت
    return a.points - b.points || rank(DIFFICULTY_ORDER, a.difficulty || "medium") - rank(DIFFICULTY_ORDER, b.difficulty || "medium");
  });

  const handleDelete = async (question) => {
    if (!confirm("هل تريد حذف هذا السؤال نهائيًا؟")) return;
    // تنظيف كل الصور المرتبطة بالسؤال ده من التخزين قبل حذفه نهائيًا
    const images = [
      ...(question.images || []).flatMap((img) => [img.before, img.after]),
      question.mcqImage?.before,
      question.mcqImage?.afterCorrect,
      question.mcqImage?.afterWrong,
      question.orderingImage?.before,
      question.orderingImage?.after,
      question.bonus?.image,
      question.bonus?.imageAfter,
      ...(question.choices || []).map((c) => c.image),
      ...(question.items || []).map((it) => it.image),
    ].filter(Boolean);
    await Promise.all(images.map(deleteStoredImage));
    actions.deleteQuestion(region.id, question.id);
  };

  return (
    <div className="stack">
      <div className="admin-toolbar">
        <h3 className="title-md" style={{ fontSize: "1.1rem" }}>
          بنك أسئلة {region.name}
        </h3>
        <button
          className="btn btn-primary"
          onClick={() => go("editor", { regionId: region.id, questionId: null })}
        >
          + سؤال جديد
        </button>
      </div>

      {region.questionBank.length > 0 && (
        <div className="row difficulty-counts">
          {DIFFICULTY_ORDER.map((d) => (
            <span key={d} className="type-tag">
              {QUESTION_DIFFICULTY_LABELS[d]}:{" "}
              {region.questionBank.filter((q) => (q.difficulty || QUESTION_DIFFICULTIES.MEDIUM) === d).length}
            </span>
          ))}
          <span className="type-tag">الإجمالي: {region.questionBank.length}</span>
        </div>
      )}

      {region.questionBank.length > 1 && (
        <div className="row question-sort-row">
          <div style={{ flex: 1, minWidth: 0 }}>
            <AppSelect
              ariaLabel="ترتيب الأسئلة"
              options={SORT_OPTIONS}
              value={sort.by}
              onChange={(by) => setSort({ ...sort, by })}
            />
          </div>
          <button
            className="btn btn-secondary btn-ghost"
            onClick={() => setSort({ ...sort, desc: !sort.desc })}
            title={sort.desc ? "تنازلي" : "تصاعدي"}
          >
            {sort.desc ? "↓ تنازلي" : "↑ تصاعدي"}
          </button>
        </div>
      )}

      {region.questionBank.length === 0 ? (
        <p className="empty-state">لا توجد أسئلة بعد. ابدأ بإضافة أول سؤال.</p>
      ) : (
        sorted.map((q) => (
            <div key={q.id} className="list-item">
              {(q.images?.[0]?.before || q.mcqImage?.before || q.orderingImage?.before) ? (
                <ThumbImage className="thumb" src={q.images?.[0]?.before || q.mcqImage?.before || q.orderingImage?.before} />
              ) : (
                <div className="thumb" />
              )}
              <div className="info">
                <div className="title">
                  {q.questionText || "(سؤال بدون نص)"}
                </div>
                <div className="sub">
                  <span className="type-tag">{QUESTION_TYPE_LABELS[q.type]}</span>
                  <span className="type-tag">{QUESTION_DIFFICULTY_LABELS[q.difficulty || "medium"]}</span>
                  {(q.images?.length > 0 || q.mcqImage?.before || q.mcqImage?.afterCorrect || q.mcqImage?.afterWrong || q.orderingImage?.before || q.orderingImage?.after) && (
                    <span className="type-tag">📷 صور</span>
                  )}
                  {q.bonus && <span className="type-tag">🎁 بونص</span>}
                  {q.points >= 0 ? "+" : ""}
                  {q.points} نقطة
                </div>
              </div>
              <div className="actions">
                <button
                  className="icon-btn edit"
                  onClick={() => go("editor", { regionId: region.id, questionId: q.id })}
                  title="تعديل"
                >
                  ✎
                </button>
                <button
                  className="icon-btn delete"
                  onClick={() => handleDelete(q)}
                  title="حذف"
                >
                  🗑
                </button>
              </div>
            </div>
          ))
      )}
    </div>
  );
}
