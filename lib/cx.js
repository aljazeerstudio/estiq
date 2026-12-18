/** Joins class names, skipping falsy ones. Usable from server and client components. */
export const cx = (...c) => c.filter(Boolean).join(" ");
