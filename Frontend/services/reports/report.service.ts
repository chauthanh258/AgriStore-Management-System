import apiClient from "../../lib/axios/client";
import type { GrossProfitReport, InventoryItem, RevenueReport, SalesBreakdown, TopSellingProduct } from "../../types/api";

export async function getRevenueReport(params: { fromDate?: string; toDate?: string; groupBy?: "day" | "month"; warehouseId?: string } = {}) {
  const response = await apiClient.get<RevenueReport>("/api/reports/revenue", { params });
  return response.data;
}

export async function getGrossProfitReport(params: { fromDate?: string; toDate?: string; warehouseId?: string } = {}) {
  const response = await apiClient.get<GrossProfitReport>("/api/reports/gross-profit", { params });
  return response.data;
}

export async function getTopSellingProducts(params: { fromDate?: string; toDate?: string; limit?: number; warehouseId?: string } = {}) {
  const response = await apiClient.get<TopSellingProduct[]>("/api/reports/top-selling-products", { params });
  return response.data;
}

export async function getInventoryReport(params: { warehouseId?: string; lowStockOnly?: boolean } = {}) {
  const response = await apiClient.get<InventoryItem[]>("/api/reports/inventory", { params });
  return response.data;
}

export async function getSalesBreakdown(params: { fromDate?: string; toDate?: string; warehouseId?: string } = {}) {
  const response = await apiClient.get<SalesBreakdown>("/api/reports/sales-breakdown", { params });
  return response.data;
}
