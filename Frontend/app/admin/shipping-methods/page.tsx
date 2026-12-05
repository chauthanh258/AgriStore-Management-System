"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Edit, Pause, Play, Plus, Trash2 } from "lucide-react";
import { AdminModal, DataTable, IconButton, PageHeader, StatusBadge } from "../../../components/admin/admin-ui";
import { getApiErrorMessage } from "../../../lib/axios/errors";
import { formatCurrency } from "../../../lib/formatters";
import {
  createShippingMethod,
  deleteShippingMethod,
  getShippingMethods,
  updateShippingMethod
} from "../../../services/shipping-methods/shipping-method.service";
import type { ShippingMethod, ShippingMethodRequest } from "../../../types/shipping-method";

const emptyForm: ShippingMethodRequest = {
  name: "",
  description: "",
  fee: 0,
  estimatedDays: 1,
  isActive: true
};

export default function ShippingMethodsPage() {
  const [methods, setMethods] = useState<ShippingMethod[]>([]);
  const [form, setForm] = useState<ShippingMethodRequest>(emptyForm);
  const [editing, setEditing] = useState<ShippingMethod | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadMethods = useCallback(async () => {
    try {
      const result = await getShippingMethods();
      setMethods(result.items);
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadMethods);
  }, [loadMethods]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(method: ShippingMethod) {
    setEditing(method);
    setForm({
      name: method.name,
      description: method.description ?? "",
      fee: method.fee,
      estimatedDays: method.estimatedDays,
      isActive: method.isActive
    });
    setError("");
    setModalOpen(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const request = { ...form, name: form.name.trim(), description: form.description.trim() };
      if (editing) await updateShippingMethod(editing.id, request);
      else await createShippingMethod(request);
      setModalOpen(false);
      setLoading(true);
      await loadMethods();
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(method: ShippingMethod) {
    setError("");
    try {
      const updated = await updateShippingMethod(method.id, {
        name: method.name,
        description: method.description ?? "",
        fee: method.fee,
        estimatedDays: method.estimatedDays,
        isActive: !method.isActive
      });
      setMethods((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    }
  }

  async function removeMethod(method: ShippingMethod) {
    if (!window.confirm(`Xóa phương thức vận chuyển “${method.name}”?`)) return;
    setError("");
    try {
      await deleteShippingMethod(method.id);
      setLoading(true);
      await loadMethods();
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="HỆ THỐNG　›　PHƯƠNG THỨC VẬN CHUYỂN"
        title="Quản lý phương thức vận chuyển"
        description="Thiết lập tên dịch vụ, phí vận chuyển và thời gian giao dự kiến."
        action={
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-2 rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" /> Thêm phương thức
          </button>
        }
      />
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </p>
      )}
      <div className="rounded-xl border border-[#dfe8dd] bg-white p-4">
        <DataTable headers={["Phương thức", "Phí vận chuyển", "Thời gian dự kiến", "Trạng thái", "Thao tác"]}>
          {loading ? (
            <tr><td className="px-3 py-6 text-center text-[#66736a]" colSpan={5}>Đang tải phương thức vận chuyển...</td></tr>
          ) : methods.length === 0 ? (
            <tr><td className="px-3 py-6 text-center text-[#66736a]" colSpan={5}>Chưa có phương thức vận chuyển.</td></tr>
          ) : methods.map((method) => (
            <tr className="hover:bg-[#f8fbf7]" key={method.id}>
              <td className="px-3 py-3">
                <b>{method.name}</b>
                <small className="block text-[10px] text-[#66736a]">{method.description || "—"}</small>
              </td>
              <td className="px-3 py-3">{formatCurrency(method.fee)}</td>
              <td className="px-3 py-3">{method.estimatedDays} ngày</td>
              <td className="px-3 py-3">
                <StatusBadge tone={method.isActive ? "green" : "gray"}>
                  {method.isActive ? "Đang hoạt động" : "Đã tạm ngưng"}
                </StatusBadge>
              </td>
              <td className="space-x-2 px-3 py-3">
                <IconButton label={`Sửa ${method.name}`} onClick={() => openEdit(method)}>
                  <Edit className="h-4 w-4" />
                </IconButton>
                <IconButton
                  label={`${method.isActive ? "Tạm ngưng" : "Kích hoạt"} ${method.name}`}
                  onClick={() => void toggleStatus(method)}
                >
                  {method.isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </IconButton>
                <IconButton
                  label={`Xóa ${method.name}`}
                  tone="danger"
                  onClick={() => void removeMethod(method)}
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </td>
            </tr>
          ))}
        </DataTable>
      </div>
      {modalOpen && (
        <AdminModal
          title={editing ? "Cập nhật phương thức vận chuyển" : "Thêm phương thức vận chuyển"}
          description="Phương thức bị tạm ngưng sẽ không hiển thị tại bước thanh toán."
          onClose={() => setModalOpen(false)}
        >
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-xs font-semibold">
              Tên phương thức
              <input
                required
                maxLength={100}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#dfe8dd] p-3 font-normal"
              />
            </label>
            <label className="block text-xs font-semibold">
              Mô tả
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#dfe8dd] p-3 font-normal"
                rows={3}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold">
                Phí vận chuyển (₫)
                <input
                  required
                  type="number"
                  min={0}
                  step="1000"
                  value={form.fee}
                  onChange={(event) => setForm((current) => ({ ...current, fee: Number(event.target.value) }))}
                  className="mt-1 w-full rounded-lg border border-[#dfe8dd] p-3 font-normal"
                />
              </label>
              <label className="block text-xs font-semibold">
                Thời gian giao (ngày)
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={form.estimatedDays}
                  onChange={(event) => setForm((current) => ({ ...current, estimatedDays: Number(event.target.value) }))}
                  className="mt-1 w-full rounded-lg border border-[#dfe8dd] p-3 font-normal"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#e7eee4] pt-4">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2 text-xs">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
                {saving ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </form>
        </AdminModal>
      )}
    </>
  );
}
