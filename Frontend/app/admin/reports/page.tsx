"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  DataTable,
  KpiGrid,
  PageHeader,
  Panel,
  StatusBadge
} from "../../../components/admin/admin-ui";
import { RevenueChart } from "../../../components/admin/revenue-chart";
import { revenueReport } from "../../../data/admin-mock";
import { products } from "../../../data/mock";
import { downloadExcelReport } from "../../../lib/excel-export";
import { formatCurrency } from "../../../lib/formatters";
import { useToast } from "../../../providers/toast-provider";
import { useAuth } from "../../../providers/auth-provider";
import { getWarehouses } from "../../../services/warehouses/warehouse.service";
import {
  getInventoryReport,
  getGrossProfitReport,
  getRevenueReport,
  getSalesBreakdown,
  getTopSellingProducts
} from "../../../services/reports/report.service";
import type {
  InventoryItem,
  GrossProfitReport,
  RevenueReport as ApiRevenueReport,
  SalesBreakdown,
  TopSellingProduct,
  Warehouse
} from "../../../types/api";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

type ReportFilters = {
  fromDate: string;
  toDate: string;
  groupBy: "day" | "month";
};
type ReportTab = "revenue" | "products" | "inventory" | "sales";

const tabs: Array<{ id: ReportTab; label: string }> = [
  { id: "revenue", label: "Doanh thu" },
  { id: "products", label: "Sản phẩm" },
  { id: "inventory", label: "Tồn kho" },
  { id: "sales", label: "Đơn hàng & thanh toán" }
];

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultFilters(): ReportFilters {
  const today = new Date();
  return {
    fromDate: localDate(new Date(today.getFullYear(), today.getMonth(), 1)),
    toDate: localDate(today),
    groupBy: "day"
  };
}

export default function ReportsPage() {
  const { session } = useAuth();
  const showToast = useToast();
  const [activeTab, setActiveTab] = useState<ReportTab>("revenue");
  const [report, setReport] = useState<ApiRevenueReport | null>(null);
  const [grossProfit, setGrossProfit] = useState<GrossProfitReport | null>(null);
  const [topProducts, setTopProducts] = useState<TopSellingProduct[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<SalesBreakdown | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!useMock);
  const [exporting, setExporting] = useState(false);
  const [filters, setFilters] = useState(defaultFilters);
  const [appliedFilters, setAppliedFilters] = useState(defaultFilters);

  useEffect(() => {
    if (useMock) return;
    let active = true;
    getWarehouses()
      .then((result) => {
        if (!active) return;
        const scopedWarehouses = session?.warehouseId
          ? result.filter((warehouse) => warehouse.id === session.warehouseId)
          : result;
        setWarehouses(scopedWarehouses);
        setWarehouseId((current) =>
          scopedWarehouses.some((warehouse) => warehouse.id === current)
            ? current
            : session?.warehouseId ?? ""
        );
      })
      .catch((loadError: unknown) => {
        if (active) {
          const message = loadError instanceof Error ? loadError.message : "Không thể tải danh sách kho.";
          setError(message);
          showToast(message, "error");
        }
      });
    return () => {
      active = false;
    };
  }, [session?.warehouseId, showToast]);

  useEffect(() => {
    if (useMock) return;
    let active = true;
    const request = activeTab === "revenue"
      ? Promise.all([
          getRevenueReport({
            ...appliedFilters,
            warehouseId: warehouseId || undefined
          }),
          getGrossProfitReport({
            fromDate: appliedFilters.fromDate,
            toDate: appliedFilters.toDate,
            warehouseId: warehouseId || undefined
          }),
          getTopSellingProducts({
            fromDate: appliedFilters.fromDate,
            toDate: appliedFilters.toDate,
            limit: 20,
            warehouseId: warehouseId || undefined
          })
        ]).then(([nextReport, nextGrossProfit, nextProducts]) => {
          if (active) {
            setReport(nextReport);
            setGrossProfit(nextGrossProfit);
            setTopProducts(nextProducts);
          }
        })
      : activeTab === "products"
        ? getTopSellingProducts({
            fromDate: appliedFilters.fromDate,
            toDate: appliedFilters.toDate,
            limit: 100,
            warehouseId: warehouseId || undefined
          }).then((result) => active && setTopProducts(result))
        : activeTab === "inventory"
          ? getInventoryReport({
              warehouseId: warehouseId || undefined,
              lowStockOnly
            }).then((result) => active && setInventory(result))
          : getSalesBreakdown({
              fromDate: appliedFilters.fromDate,
              toDate: appliedFilters.toDate,
              warehouseId: warehouseId || undefined
            }).then((result) => active && setSales(result));

    request
      .catch((loadError: unknown) => {
        if (!active) return;
        const message = loadError instanceof Error ? loadError.message : "Không thể tải báo cáo.";
        setError(message);
        showToast(message, "error");
        if (activeTab === "revenue") {
          setReport(null);
          setGrossProfit(null);
          setTopProducts([]);
        } else if (activeTab === "products") {
          setTopProducts([]);
        } else if (activeTab === "inventory") {
          setInventory([]);
        } else {
          setSales(null);
        }
      })
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [activeTab, appliedFilters, lowStockOnly, showToast, warehouseId]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.fromDate > filters.toDate) {
      const message = "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.";
      setError(message);
      showToast(message, "error");
      return;
    }
    setError("");
    setLoading(!useMock);
    setAppliedFilters({ ...filters });
    showToast("Đã áp dụng bộ lọc báo cáo.", "success");
  }

  function selectTab(tab: ReportTab) {
    setActiveTab(tab);
    setError("");
    setLoading(!useMock);
    showToast(`Đang xem báo cáo: ${tabs.find((item) => item.id === tab)?.label ?? tab}.`, "info");
  }

  async function exportReport() {
    setExporting(true);
    try {
      const filename = `agristore-${activeTab}-${appliedFilters.fromDate}-${appliedFilters.toDate}.xlsx`;
      const title = tabs.find((item) => item.id === activeTab)?.label ?? "Báo cáo";
      const period = activeTab === "inventory"
        ? "Tồn kho hiện tại"
        : `${appliedFilters.fromDate} đến ${appliedFilters.toDate}`;
      let rows: Array<Array<string | number>>;
      if (activeTab === "revenue") {
        const current = useMock ? revenueReport : report;
        if (!current?.periods.length) throw new Error("Không có dữ liệu doanh thu để xuất.");
        rows = [
          ["Báo cáo doanh thu"],
          ["Kỳ", "Doanh thu", "Đơn đã thanh toán"],
          ...current.periods.map((period) => [period.period, period.revenue, period.paidOrderCount])
        ];
        if (!useMock && grossProfit) {
          rows.push(
            [],
            ["Báo cáo lợi nhuận gộp"],
            ["Doanh thu thuần", "Giá vốn hàng bán", "Lợi nhuận gộp", "Đơn được tính", "Đơn thiếu snapshot"],
            [
              grossProfit.netSales,
              grossProfit.costOfGoodsSold,
              grossProfit.grossProfit,
              grossProfit.includedPaidOrderCount,
              grossProfit.excludedPaidOrderCount
            ]
          );
        }
      } else if (activeTab === "products") {
        const current = useMock
          ? products.slice(0, 5).map((product, index) => ({
              productCode: product.code,
              productName: product.name,
              quantitySold: 284 - index * 36,
              revenue: product.sellingPrice * (284 - index * 36)
            }))
          : topProducts;
        if (!current.length) throw new Error("Không có dữ liệu sản phẩm để xuất.");
        rows = [
          ["Mã sản phẩm", "Tên sản phẩm", "Số lượng bán", "Doanh thu"],
          ...current.map((product) => [product.productCode, product.productName, product.quantitySold, product.revenue])
        ];
      } else if (activeTab === "inventory") {
        if (useMock || !inventory.length) throw new Error("Không có dữ liệu tồn kho API để xuất.");
        rows = [
          ["Mã sản phẩm", "Sản phẩm", "Kho", "Tồn thực tế", "Đang giữ", "Khả dụng", "Ngưỡng cảnh báo", "Cảnh báo thấp"],
          ...inventory.map((item) => [
            item.productCode,
            item.productName,
            item.warehouseName,
            item.quantity,
            item.reservedQuantity,
            item.availableQuantity,
            item.minStockAlert,
            item.isLowStock ? "Có" : "Không"
          ])
        ];
      } else {
        if (useMock || !sales) throw new Error("Không có dữ liệu đơn hàng API để xuất.");
        rows = [
          ["Nhóm", "Trạng thái / phương thức", "Số đơn / giao dịch", "Tổng tiền"],
          ...sales.ordersByStatus.map((item) => ["Trạng thái đơn", item.status, item.orderCount, item.totalAmount]),
          ...sales.paidPaymentsByMethod.map((item) => ["Phương thức thanh toán đã trả", item.paymentMethod, item.paymentCount, item.totalAmount])
        ];
      }

      await downloadExcelReport(filename, title, period, rows);
      showToast("Đã xuất báo cáo Excel thành công.", "success");
    } catch (exportError) {
      showToast(exportError instanceof Error ? exportError.message : "Không thể xuất báo cáo.", "error");
    } finally {
      setExporting(false);
    }
  }

  const currentReport = useMock ? revenueReport : report;
  const displayedProducts = useMock
    ? products.slice(0, 5).map((product, index) => ({
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        quantitySold: 284 - index * 36,
        revenue: product.sellingPrice * (284 - index * 36)
      }))
    : topProducts;
  const hasExportData = activeTab === "revenue"
    ? Boolean(currentReport?.periods.length)
    : activeTab === "products"
      ? displayedProducts.length > 0
      : activeTab === "inventory"
        ? !useMock && inventory.length > 0
        : !useMock && Boolean(sales);

  return (
    <>
      <PageHeader
        eyebrow="HỆ THỐNG & BÁO CÁO › THỐNG KÊ"
        title="Báo cáo & thống kê"
        description="Doanh thu, sản phẩm bán chạy, tồn kho và trạng thái đơn/thanh toán."
        action={
          <button
            type="button"
            disabled={loading || exporting || !hasExportData}
            onClick={exportReport}
            className="rounded-lg border border-[#dfe8dd] px-4 py-2 text-xs font-bold text-[#006948] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? "Đang tạo Excel..." : "Xuất Excel (.xlsx)"}
          </button>
        }
      />
      {useMock && (
        <div className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Doanh thu và sản phẩm đang dùng dữ liệu minh họa. Báo cáo tồn kho và đơn hàng cần kết nối API.
        </div>
      )}
      {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
      <div role="tablist" aria-label="Loại báo cáo" className="mb-5 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => selectTab(tab.id)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${activeTab === tab.id ? "bg-[#006948] text-white" : "border border-[#dfe8dd] bg-white text-[#34443a]"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {activeTab === "revenue" && (
        <KpiGrid
          items={[
            {
              label: "Tổng doanh thu",
              value: currentReport?.totalRevenue ?? "—",
              hint: currentReport ? `${currentReport.fromDate} — ${currentReport.toDate}` : loading ? "Đang tải dữ liệu..." : "Chưa có dữ liệu",
              tone: "green"
            },
            {
              label: "Đơn đã thanh toán",
              value: currentReport?.paidOrderCount ?? "—",
              hint: "Trong khoảng thời gian đã chọn",
              tone: "blue"
            },
            {
              label: "Giá trị đơn trung bình",
              value: currentReport && currentReport.paidOrderCount > 0
                ? currentReport.totalRevenue / currentReport.paidOrderCount
                : "—",
              hint: "Doanh thu / số đơn đã thanh toán"
            },
            {
              label: "Lợi nhuận gộp",
              value: grossProfit ? formatCurrency(grossProfit.grossProfit) : "—",
              hint: grossProfit
                ? `Tính ${grossProfit.includedPaidOrderCount} đơn; loại ${grossProfit.excludedPaidOrderCount} đơn thiếu giá vốn`
                : useMock ? "Chỉ có trên dữ liệu API" : "Đang tải hoặc chưa có dữ liệu"
            }
          ]}
        />
      )}
      {activeTab === "revenue" && !useMock && grossProfit && (
        <p className="mb-4 text-xs text-[#66736a]">
          Lợi nhuận gộp = doanh thu hàng hóa sau giảm giá trừ giá vốn snapshot; không bao gồm phí giao hàng.
          Đơn cũ thiếu giá vốn được loại khỏi phép tính.
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        {activeTab === "revenue" && (
          <>
            <Panel title="Diễn biến doanh thu theo kỳ">
              {loading ? (
                <p className="grid h-64 place-items-center text-xs text-[#66736a]">Đang tải báo cáo...</p>
              ) : currentReport ? (
                <RevenueChart data={currentReport.periods} />
              ) : (
                <p className="grid h-64 place-items-center text-xs text-[#66736a]">Không có dữ liệu doanh thu trong kỳ này.</p>
              )}
            </Panel>
            <Panel title="Bộ lọc báo cáo">
              <form onSubmit={applyFilters} className="grid gap-3 text-xs">
                <label>Từ ngày
                  <input className="mt-1 block w-full rounded border p-2" type="date" required value={filters.fromDate} onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
                </label>
                <label>Đến ngày
                  <input className="mt-1 block w-full rounded border p-2" type="date" required value={filters.toDate} onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
                </label>
                <label>Nhóm dữ liệu
                  <select className="block w-full rounded border p-2" value={filters.groupBy} onChange={(event) => setFilters((current) => ({ ...current, groupBy: event.target.value === "month" ? "month" : "day" }))}>
                    <option value="day">Theo ngày</option><option value="month">Theo tháng</option>
                  </select>
                </label>
                <button disabled={loading} className="rounded bg-[#006948] p-3 font-bold text-white disabled:opacity-50">{loading ? "Đang tải..." : "Áp dụng báo cáo"}</button>
                {useMock && <p className="text-[10px] text-[#66736a]">Bộ lọc ngày áp dụng khi kết nối API.</p>}
              </form>
            </Panel>
          </>
        )}
        {activeTab === "products" && (
          <Panel title="Sản phẩm bán chạy trong kỳ" className="xl:col-span-2">
            {loading ? <p className="py-8 text-center text-xs">Đang tải sản phẩm...</p> : displayedProducts.length ? (
              <DataTable headers={["Mã", "Sản phẩm", "Số lượng", "Doanh thu"]}>
                {displayedProducts.map((product) => (
                  <tr key={product.productId}>
                    <td className="px-3 py-3">{product.productCode}</td>
                    <td className="px-3 py-3">{product.productName}</td>
                    <td className="px-3 py-3">{product.quantitySold}</td>
                    <td className="px-3 py-3">{formatCurrency(product.revenue)}</td>
                  </tr>
                ))}
              </DataTable>
            ) : <p className="py-8 text-center text-xs text-[#66736a]">Không có sản phẩm bán trong kỳ này.</p>}
          </Panel>
        )}
        {activeTab === "inventory" && (
          <Panel title="Tồn kho theo kho và trạng thái cảnh báo" className="xl:col-span-2">
            {useMock ? (
              <p className="py-8 text-center text-xs text-[#66736a]">Bật API để xem tồn kho thực tế và xuất báo cáo.</p>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
                  <label>Kho
                    <select disabled={Boolean(session?.warehouseId)} value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setLoading(true); setError(""); }} className="ml-2 rounded border p-2">
                      {!session?.warehouseId && <option value="">Tất cả kho</option>}
                      {warehouses.map((warehouse) => <option value={warehouse.id} key={warehouse.id}>{warehouse.name}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={lowStockOnly} onChange={(event) => { setLowStockOnly(event.target.checked); setLoading(true); setError(""); }} />
                    Chỉ hiển thị dưới ngưỡng
                  </label>
                </div>
                {loading ? <p className="py-8 text-center text-xs">Đang tải tồn kho...</p> : inventory.length ? (
                  <DataTable headers={["Mã", "Sản phẩm", "Kho", "Tồn thực tế", "Đang giữ", "Khả dụng", "Ngưỡng", "Trạng thái"]}>
                    {inventory.map((item) => (
                      <tr key={`${item.productId}-${item.warehouseId}`}>
                        <td className="px-3 py-3">{item.productCode}</td><td className="px-3 py-3">{item.productName}</td>
                        <td className="px-3 py-3">{item.warehouseName}</td><td className="px-3 py-3">{item.quantity}</td>
                        <td className="px-3 py-3">{item.reservedQuantity}</td><td className="px-3 py-3">{item.availableQuantity}</td>
                        <td className="px-3 py-3">{item.minStockAlert}</td>
                        <td className="px-3 py-3"><StatusBadge tone={item.isLowStock ? "amber" : "green"}>{item.isLowStock ? "Tồn thấp" : "Đủ tồn"}</StatusBadge></td>
                      </tr>
                    ))}
                  </DataTable>
                ) : <p className="py-8 text-center text-xs text-[#66736a]">Không có dữ liệu tồn kho phù hợp.</p>}
              </>
            )}
          </Panel>
        )}
        {activeTab === "sales" && (
          <Panel title="Đơn hàng và phương thức thanh toán" className="xl:col-span-2">
            {useMock ? <p className="py-8 text-center text-xs text-[#66736a]">Bật API để xem báo cáo đơn hàng và thanh toán.</p> : loading ? (
              <p className="py-8 text-center text-xs">Đang tải tổng hợp...</p>
            ) : sales ? (
              <div className="grid gap-5 lg:grid-cols-2">
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Đơn theo trạng thái</h3>
                  {sales.ordersByStatus.length ? <DataTable headers={["Trạng thái", "Số đơn", "Tổng giá trị"]}>
                    {sales.ordersByStatus.map((item) => <tr key={item.status}><td className="px-3 py-3">{item.status}</td><td className="px-3 py-3">{item.orderCount}</td><td className="px-3 py-3">{formatCurrency(item.totalAmount)}</td></tr>)}
                  </DataTable> : <p className="py-6 text-xs text-[#66736a]">Không có đơn trong kỳ.</p>}
                </section>
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Thanh toán thành công theo phương thức</h3>
                  {sales.paidPaymentsByMethod.length ? <DataTable headers={["Phương thức", "Giao dịch", "Tổng tiền"]}>
                    {sales.paidPaymentsByMethod.map((item) => <tr key={item.paymentMethod}><td className="px-3 py-3">{item.paymentMethod}</td><td className="px-3 py-3">{item.paymentCount}</td><td className="px-3 py-3">{formatCurrency(item.totalAmount)}</td></tr>)}
                  </DataTable> : <p className="py-6 text-xs text-[#66736a]">Không có giao dịch đã thanh toán trong kỳ.</p>}
                </section>
              </div>
            ) : <p className="py-8 text-center text-xs text-[#66736a]">Không có dữ liệu trong kỳ này.</p>}
          </Panel>
        )}
        {activeTab === "revenue" && (
          <Panel title="Top sản phẩm bán chạy">
            {displayedProducts.length ? (
              <DataTable headers={["Sản phẩm", "Số lượng", "Doanh thu"]}>
                {displayedProducts.slice(0, 5).map((product) => (
                  <tr key={product.productId}><td className="px-3 py-3">{product.productName}</td><td className="px-3 py-3">{product.quantitySold}</td><td className="px-3 py-3">{formatCurrency(product.revenue)}</td></tr>
                ))}
              </DataTable>
            ) : <p className="py-8 text-center text-xs text-[#66736a]">{loading ? "Đang tải sản phẩm..." : "Không có sản phẩm bán trong kỳ này."}</p>}
          </Panel>
        )}
      </div>
      {(activeTab === "products" || activeTab === "sales") && (
        <Panel title="Bộ lọc thời gian" className="mt-5">
          <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3 text-xs">
            <label>Từ ngày<input className="mt-1 block rounded border p-2" type="date" required value={filters.fromDate} onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} /></label>
            <label>Đến ngày<input className="mt-1 block rounded border p-2" type="date" required value={filters.toDate} onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} /></label>
            <button disabled={loading} className="rounded bg-[#006948] px-4 py-2 font-bold text-white disabled:opacity-50">{loading ? "Đang tải..." : "Áp dụng"}</button>
          </form>
        </Panel>
      )}
    </>
  );
}
