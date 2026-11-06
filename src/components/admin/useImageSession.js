import { useEffect, useRef } from "react";
import { beginImageSession, commitImageSession, rollbackImageSession } from "../../storage/imageCache.js";

/**
 * جلسة تعديل صور لمحرر (سؤال/مساعد): الصور القديمة المستبدلة بتتحذف بعد «حفظ» بس،
 * ولو خرجت من غير حفظ الصور الجديدة بتتشال والقديمة بتفضل زي ما هي.
 */
export default function useImageSession() {
  const committed = useRef(false);
  useEffect(() => {
    committed.current = false;
    beginImageSession();
    return () => {
      if (!committed.current) rollbackImageSession();
    };
  }, []);
  return {
    commit: () => {
      committed.current = true;
      return commitImageSession();
    },
  };
}
