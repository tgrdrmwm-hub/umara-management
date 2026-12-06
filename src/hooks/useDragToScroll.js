import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Reusable hook to enable horizontal drag-to-scroll using left mouse button
 * on wide scrollable containers (tables, filter strips, etc.).
 */
export function useDragToScroll({ multiplier = 1.4 } = {}) {
  const ref = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const startXRef = useRef(0);
  const scrollStartRef = useRef(0);
  const draggingRef = useRef(false);
  const didDragRef = useRef(false);

  const updateScrollState = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = ref.current;
    window.addEventListener("resize", updateScrollState);

    let observer;
    if (el && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }

    return () => {
      window.removeEventListener("resize", updateScrollState);
      observer?.disconnect();
    };
  }, [updateScrollState]);

  useEffect(() => {
    const stopDrag = () => {
      draggingRef.current = false;
      setIsDragging(false);
    };
    window.addEventListener("mouseup", stopDrag);
    return () => window.removeEventListener("mouseup", stopDrag);
  }, []);

  const onMouseDown = useCallback((e) => {
    // Hanya aktif untuk tombol klik kiri mouse
    if (e.button !== 0) return;
    if (
      e.target.closest(
        "button, a, input, select, textarea, option, label, [role='button'], .no-drag",
      )
    ) {
      return;
    }

    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;

    draggingRef.current = true;
    didDragRef.current = false;
    setIsDragging(true);
    startXRef.current = e.pageX - el.getBoundingClientRect().left;
    scrollStartRef.current = el.scrollLeft;
  }, []);

  const onMouseMove = useCallback(
    (e) => {
      if (!draggingRef.current || !ref.current) return;
      const el = ref.current;
      const x = e.pageX - el.getBoundingClientRect().left;
      const delta = x - startXRef.current;

      if (Math.abs(delta) > 4) {
        didDragRef.current = true;
      }

      e.preventDefault();
      el.scrollLeft = scrollStartRef.current - delta * multiplier;
      updateScrollState();
    },
    [multiplier, updateScrollState],
  );

  const onMouseUp = useCallback(() => {
    draggingRef.current = false;
    setIsDragging(false);
  }, []);

  const onClickCapture = useCallback((e) => {
    if (didDragRef.current) {
      e.stopPropagation();
      e.preventDefault();
      didDragRef.current = false;
    }
  }, []);

  const scrollByDirection = useCallback(
    (direction, distance = 320) => {
      const el = ref.current;
      if (!el) return;
      el.scrollBy({
        left: direction === "left" ? -distance : distance,
        behavior: "smooth",
      });
      setTimeout(updateScrollState, 320);
    },
    [updateScrollState],
  );

  const hasOverflow = canScrollLeft || canScrollRight;

  return {
    ref,
    isDragging,
    canScrollLeft,
    canScrollRight,
    hasOverflow,
    scrollByDirection,
    updateScrollState,
    dragClassName: hasOverflow
      ? isDragging
        ? "cursor-grabbing select-none"
        : "cursor-grab select-none"
      : "",
    containerProps: {
      ref,
      onMouseDown,
      onMouseMove,
      onMouseUp,
      onClickCapture,
      onScroll: updateScrollState,
    },
  };
}
