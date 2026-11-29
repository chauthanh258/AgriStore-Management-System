export const ADMIN_NAV_PERMISSION_BY_SLUG: Record<string, readonly string[]> = {
  dashboard: ["reports.view"],
  pos: ["operations.manage"],
  orders: ["operations.manage"],
  products: ["products.view"],
  inventory: ["operations.manage"],
  "purchase-orders": ["operations.manage"],
  customers: ["customers.manage"],
  reviews: ["catalog.manage"],
  vouchers: ["catalog.manage"],
  reports: ["reports.view"],
  staff: ["users.read"]
};

const exemptAdminPaths = new Set([
  "/admin/login",
  "/admin/doi-mat-khau",
  "/admin/thong-tin-ca-nhan"
]);

export function getAdminRoutePermissions(pathname: string): readonly string[] | null {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  if (exemptAdminPaths.has(normalizedPath)) return null;

  if (normalizedPath === "/admin") {
    return ADMIN_NAV_PERMISSION_BY_SLUG.dashboard;
  }

  const route = Object.entries(ADMIN_NAV_PERMISSION_BY_SLUG).find(
    ([slug]) =>
      normalizedPath === `/admin/${slug}` ||
      normalizedPath.startsWith(`/admin/${slug}/`)
  );
  return route?.[1] ?? [];
}
