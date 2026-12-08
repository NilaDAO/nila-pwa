// A read that failed stays failed while it tries again (8 Dec, SCF T2 row 26). react-query 5 puts a query with no data
// back to 'pending' on every refetch and clears its error, so a screen mounting (its own refetch) hid the failure: the
// app went back to its loader, or showed "…" for good, instead of naming what did not load.
export const readFailed = (q) => !!q && (q.isError || (q.data === undefined && (q.errorUpdatedAt || 0) > (q.dataUpdatedAt || 0)));
